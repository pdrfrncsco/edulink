from django.db import transaction
from django.http import HttpResponse
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.notifications import send_academic_activation_email
from apps.core.permissions import (
    IsPlatformAdminOrSchoolSecretary,
    TenantScopedMixin,
    get_user_profile,
    is_platform_admin,
)
from apps.tenants.models import School
from .models import AcademicUser, Enrollment
from .serializers import (
    AcademicUserSerializer,
    CSVImportUploadSerializer,
    EnrollmentSerializer,
)
from .services.csv_importer import CSVImporterService, migrate_school_email_domain
from .tasks import send_academic_activation_email_task


class AcademicUserViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    """Directório completo de estudantes e professores isolado por escola."""
    queryset = AcademicUser.objects.all().select_related('school').order_by('full_name', 'id')
    serializer_class = AcademicUserSerializer
    permission_classes = [IsPlatformAdminOrSchoolSecretary]
    search_fields = ['full_name', 'institutional_email', 'bi_or_student_id']
    filterset_fields = ['school', 'role', 'is_active']

    @action(detail=True, methods=['post'], url_path='send-activation-email')
    def send_activation_email(self, request, pk=None):
        """Envia o convite de ativação da conta institucional (.edu.ao) ao utilizador."""
        academic_user = self.get_object()
        recipient_email = (request.data.get('email') or '').strip()
        run_async = str(request.query_params.get('async', 'false')).lower() == 'true'

        if run_async:
            target = recipient_email or academic_user.personal_email or academic_user.institutional_email
            task = send_academic_activation_email_task.delay(str(academic_user.id), target)
            return Response({'status': 'queued', 'task_id': str(task.id), 'recipient': target}, status=status.HTTP_202_ACCEPTED)

        try:
            info = send_academic_activation_email(academic_user, recipient_email=recipient_email or None)
            return Response({'message': f"Convite de ativação enviado para {info['recipient']}.", **info}, status=status.HTTP_200_OK)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['post'], url_path='send-bulk-activation-emails')
    def send_bulk_activation_emails(self, request):
        """Envia convites de ativação em lote para contas ativas ainda não ativadas no Portal."""
        school_id = request.data.get('school_id')
        if not school_id:
            return Response({'detail': 'school_id é obrigatório.'}, status=status.HTTP_400_BAD_REQUEST)

        if not is_platform_admin(request.user):
            profile = get_user_profile(request.user)
            if not profile or not profile.school_id or str(profile.school_id) != str(school_id):
                raise PermissionDenied('Não tem permissão para enviar convites noutra escola.')

        run_async = str(request.query_params.get('async', 'false')).lower() == 'true'
        pending_users = AcademicUser.objects.select_related('school').filter(
            school_id=school_id,
            is_active=True,
            account_profile__isnull=True,
        )
        sent = 0
        for academic_user in pending_users:
            target = (academic_user.personal_email or '').strip() or (academic_user.institutional_email or '').strip()
            if not target:
                continue
            if run_async:
                send_academic_activation_email_task.delay(str(academic_user.id), target)
            else:
                send_academic_activation_email(academic_user, recipient_email=target)
            sent += 1

        return Response({'sent': sent, 'async': run_async}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='migrate-domain')
    def migrate_domain(self, request):
        """Converte contas criadas em modo demo (@slug.edulink.ao) para o domínio oficial (.edu.ao)."""
        school_id = request.data.get('school_id')
        if not school_id:
            return Response({'detail': 'school_id é obrigatório.'}, status=status.HTTP_400_BAD_REQUEST)

        if not is_platform_admin(request.user):
            profile = get_user_profile(request.user)
            if not profile or not profile.school_id or str(profile.school_id) != str(school_id):
                raise PermissionDenied('Não tem permissão para migrar e-mails noutra escola.')

        school = School.objects.filter(id=school_id).first()
        if not school:
            return Response({'detail': 'Escola não encontrada.'}, status=status.HTTP_404_NOT_FOUND)

        try:
            result = migrate_school_email_domain(school)
            return Response(result, status=status.HTTP_200_OK)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)


class EnrollmentViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    """Gestão de matrículas e turmas por ano lectivo isolada por escola."""
    queryset = Enrollment.objects.all().select_related('user', 'school').order_by('-academic_year', 'user__full_name', 'id')
    serializer_class = EnrollmentSerializer
    permission_classes = [IsPlatformAdminOrSchoolSecretary]
    search_fields = ['user__full_name', 'user__institutional_email', 'grade_class']
    filterset_fields = ['school', 'status', 'academic_year']

    @action(detail=False, methods=['post'], url_path='promote-year')
    def promote_year(self, request):
        """Promove matrículas ativas para o novo ano lectivo e gradua turmas finalistas."""
        school_id = request.data.get('school_id')
        source_year = (request.data.get('source_academic_year') or '').strip()
        target_year = (request.data.get('target_academic_year') or '').strip()
        grade_class_map = request.data.get('grade_class_map') or {}
        graduating_classes = {
            str(g).strip() for g in (request.data.get('graduating_classes') or []) if str(g).strip()
        }

        if not school_id or not source_year or not target_year:
            return Response(
                {'detail': 'school_id, source_academic_year e target_academic_year são obrigatórios.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if source_year == target_year:
            return Response(
                {'detail': 'O novo ano lectivo deve ser diferente do ano de origem.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not isinstance(grade_class_map, dict):
            return Response(
                {'detail': 'grade_class_map deve ser um objeto JSON origem->destino.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not is_platform_admin(request.user):
            profile = get_user_profile(request.user)
            if not profile or not profile.school_id or str(profile.school_id) != str(school_id):
                raise PermissionDenied('Não tem permissão para promover matrículas noutra escola.')

        school = School.objects.filter(id=school_id).first()
        if not school:
            return Response({'detail': 'Escola não encontrada.'}, status=status.HTTP_404_NOT_FOUND)

        promoted = 0
        graduated = 0
        already_enrolled = 0

        with transaction.atomic():
            source_enrollments = list(
                Enrollment.objects.select_related('user').filter(
                    school=school,
                    academic_year=source_year,
                    status=Enrollment.Status.ACTIVE,
                )
            )
            for enr in source_enrollments:
                if enr.grade_class in graduating_classes:
                    enr.status = Enrollment.Status.GRADUATED
                    enr.save()
                    graduated += 1
                    continue

                next_grade = str(grade_class_map.get(enr.grade_class) or enr.grade_class).strip() or 'Geral'
                _, created = Enrollment.objects.get_or_create(
                    user=enr.user,
                    school=school,
                    academic_year=target_year,
                    defaults={
                        'grade_class': next_grade,
                        'status': Enrollment.Status.ACTIVE,
                    },
                )
                if created:
                    promoted += 1
                else:
                    already_enrolled += 1

        return Response(
            {
                'school': school.name,
                'source_academic_year': source_year,
                'target_academic_year': target_year,
                'promoted_count': promoted,
                'graduated_count': graduated,
                'already_enrolled_count': already_enrolled,
            },
            status=status.HTTP_200_OK,
        )


class CSVImportAPIView(generics.CreateAPIView):
    """
    Endpoint para envio em lote de listas de turmas e matrículas (.csv ou .xlsx).
    Gera automaticamente os e-mails .edu.ao restrito à escola do utilizador.
    """
    parser_classes = [MultiPartParser, FormParser]
    serializer_class = CSVImportUploadSerializer
    permission_classes = [IsPlatformAdminOrSchoolSecretary]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        school_id = serializer.validated_data['school_id']
        file_obj = serializer.validated_data['file']
        academic_year = serializer.validated_data.get('academic_year', '2026/2027')
        dry_run = str(
            request.query_params.get('dry_run') or request.data.get('dry_run') or 'false'
        ).lower() == 'true'

        if not is_platform_admin(request.user):
            profile = get_user_profile(request.user)
            if not profile or not profile.school_id or str(profile.school_id) != str(school_id):
                raise PermissionDenied('Não tem permissão para importar utilizadores noutra instituição.')

        school = School.objects.filter(id=school_id).first()
        if not school:
            return Response(
                {'detail': 'Escola não encontrada para o ID fornecido.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            stats = CSVImporterService.import_directory_csv(
                school=school,
                file_content_or_stream=file_obj,
                default_academic_year=academic_year,
                dry_run=dry_run,
            )
            return Response({
                'message': (
                    'Pré-visualização do ficheiro processada com sucesso.'
                    if dry_run
                    else 'Ficheiro processado com sucesso.'
                ),
                'dry_run': dry_run,
                'school': school.name,
                'domain': school.domain,
                'stats': stats,
            }, status=status.HTTP_200_OK)
        except Exception as exc:
            return Response(
                {'detail': f'Erro ao processar ficheiro: {str(exc)}'},
                status=status.HTTP_400_BAD_REQUEST,
            )


class DirectorySampleXLSXAPIView(APIView):
    """Devolve o ficheiro modelo oficial Excel (.xlsx) para importação do directório."""

    permission_classes = [IsPlatformAdminOrSchoolSecretary]

    def get(self, request):
        content = CSVImporterService.build_sample_xlsx_bytes()
        response = HttpResponse(
            content,
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        response['Content-Disposition'] = 'attachment; filename="turma_exemplo_angola.xlsx"'
        return response
