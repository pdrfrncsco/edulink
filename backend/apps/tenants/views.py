import mimetypes
from pathlib import Path

from django.conf import settings
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import (
    IsPlatformAdmin,
    IsPlatformAdminOrSchoolSecretary,
    TenantScopedMixin,
    get_user_profile,
    is_platform_admin,
)
from apps.core.throttling import ActionScopedThrottleMixin
from .models import CloudIntegration, DemoLead, OnboardingDocument, PlatformAuditLog, School
from .serializers import (
    CloudIntegrationSerializer,
    DemoLeadPublicSerializer,
    DemoLeadSerializer,
    OnboardingDocumentReviewSerializer,
    OnboardingDocumentSerializer,
    PlatformAuditLogSerializer,
    SchoolOnboardSerializer,
    SchoolPublicSerializer,
    SchoolSerializer,
)
from .services.audit import record_audit_log


def _get_authorized_school_or_403(request, school_id) -> School:
    """Garante isolamento estrito de tenant para operações em sub-recursos de uma escola."""
    school = get_object_or_404(School, id=school_id)
    if is_platform_admin(request.user):
        return school
    profile = get_user_profile(request.user)
    if not profile or str(profile.school_id) != str(school.id):
        raise PermissionDenied('Não tem permissão para aceder aos dados desta instituição.')
    return school


class SchoolViewSet(viewsets.ModelViewSet):
    """
    CRUD das instituições de ensino (Tenants).
    Administradores veem todas; Secretarias veem apenas a sua escola.
    """

    queryset = School.objects.prefetch_related('onboarding_documents', 'cloud_integrations')
    serializer_class = SchoolSerializer
    permission_classes = [IsPlatformAdminOrSchoolSecretary]
    search_fields = ['name', 'domain', 'preview_slug', 'nif', 'alvara_med_mescti']
    filterset_fields = [
        'is_active',
        'institution_type',
        'province',
        'apd_notified',
        'dns_status',
        'google_status',
        'microsoft_status',
        'canva_status',
    ]

    def get_queryset(self):
        qs = super().get_queryset()
        if is_platform_admin(self.request.user):
            return qs
        profile = get_user_profile(self.request.user)
        if not profile or not profile.school_id:
            return qs.none()
        return qs.filter(id=profile.school_id)

    def perform_create(self, serializer):
        if is_platform_admin(self.request.user):
            serializer.save()
            return
        profile = get_user_profile(self.request.user)
        if profile and profile.school_id:
            raise PermissionDenied('A sua conta já está vinculada a uma instituição.')
        school = serializer.save()
        if profile:
            profile.school = school
            profile.save(update_fields=['school'])

    def get_permissions(self):
        if self.action in ('toggle_active', 'destroy'):
            return [IsPlatformAdmin()]
        return [IsPlatformAdminOrSchoolSecretary()]

    def perform_update(self, serializer):
        if is_platform_admin(self.request.user):
            school = serializer.save()
            record_audit_log(
                actor=self.request.user,
                school=school,
                action='SCHOOL_PIPELINE_UPDATED',
                target_type='School',
                target_id=str(school.id),
                summary=f"Pipeline/flags atualizados para {school.name} (domínio={school.domain or 'demo'}).",
                metadata={
                    'domain': school.domain,
                    'dns_status': school.dns_status,
                    'google_status': school.google_status,
                    'microsoft_status': school.microsoft_status,
                    'canva_status': school.canva_status,
                    'enable_erp_sync': school.enable_erp_sync,
                    'enable_benefits_club': school.enable_benefits_club,
                    'enable_online_payments': school.enable_online_payments,
                },
            )
            return
        # Secretarias não podem alterar ativação global, selo APD, pipeline externo nem feature flags
        inst = serializer.instance
        serializer.save(
            is_active=inst.is_active,
            apd_notified=inst.apd_notified,
            apd_dossier_number=inst.apd_dossier_number,
            dns_status=inst.dns_status,
            google_status=inst.google_status,
            microsoft_status=inst.microsoft_status,
            canva_status=inst.canva_status,
            enable_erp_sync=inst.enable_erp_sync,
            enable_benefits_club=inst.enable_benefits_club,
            enable_online_payments=inst.enable_online_payments,
        )

    @action(detail=True, methods=['post'])
    def toggle_active(self, request, pk=None):
        school = self.get_object()
        school.is_active = not school.is_active
        school.save(update_fields=['is_active', 'updated_at'])
        record_audit_log(
            actor=request.user,
            school=school,
            action='SCHOOL_STATUS_TOGGLED',
            target_type='School',
            target_id=str(school.id),
            summary=f"Estado da escola {school.name} alterado para {'ativa' if school.is_active else 'inativa'}.",
            metadata={'is_active': school.is_active},
        )
        return Response({
            'status': 'updated',
            'is_active': school.is_active,
            'message': f"A instituição {school.name} está agora {'ativa' if school.is_active else 'inativa'}.",
        })


class SchoolPublicDetailView(generics.RetrieveAPIView):
    """
    Endpoint público consumido pelo Next.js para renderizar tanto domínios oficiais
    (.edu.ao / próprios) quanto subdomínios de demonstração ({slug}.edulink.ao).
    """

    permission_classes = [AllowAny]
    serializer_class = SchoolPublicSerializer

    def get_object(self):
        domain = self.request.query_params.get('domain', '')
        return School.resolve_by_host(domain, allow_bare_slug=True)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        if not instance:
            return Response(
                {'detail': 'Escola não encontrada para este domínio ou subdomínio.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        serializer = self.get_serializer(instance)
        return Response(serializer.data)


class SchoolOnboardAPIView(generics.CreateAPIView):
    """
    Endpoint do Wizard de Onboarding para adesão de uma nova instituição.
    Vincula automaticamente a escola criada ao perfil da secretaria solicitante.
    """

    permission_classes = [IsPlatformAdminOrSchoolSecretary]
    serializer_class = SchoolOnboardSerializer

    def create(self, request, *args, **kwargs):
        profile = get_user_profile(request.user)
        if not is_platform_admin(request.user) and profile and profile.school_id:
            raise PermissionDenied('A sua conta de secretaria já possui uma instituição associada.')

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        school = serializer.save()

        if profile and not profile.school_id and not is_platform_admin(request.user):
            profile.school = school
            profile.save(update_fields=['school'])

        next_steps = []
        if not school.domain:
            next_steps.append(
                f'Validar a pré-visualização em https://{school.effective_site_host} e submeter pedido de domínio .edu.ao no DNS.AO'
            )
        else:
            next_steps.append(f'Configurar registos DNS (TXT, MX, SPF, DKIM, DMARC) para {school.domain}')

        next_steps.extend([
            'Anexar/validar Alvará MED/MESCTI, NIF, BI do diretor e Mandato Técnico',
            'Submeter acreditação ao Google Workspace for Education e Microsoft 365 (A1)',
            'Ativar Canva para Educação gratuito via SSO (K-12)'
            if school.is_canva_k12_eligible
            else 'Registar instituição na SheerID, UNiDAYS e GitHub Education (Ensino Superior)',
            'Importar a lista de estudantes e docentes via CSV e gerar dossiê APD',
        ])

        return Response({
            'message': 'Instituição registada com sucesso na EduLink.',
            'school_id': str(school.id),
            'domain': school.domain,
            'preview_slug': school.preview_slug,
            'effective_site_host': school.effective_site_host,
            'institution_type': school.institution_type,
            'is_canva_k12_eligible': school.is_canva_k12_eligible,
            'next_steps': next_steps,
        }, status=status.HTTP_201_CREATED)


class SchoolOnboardingDocumentListCreateView(APIView):
    """
    Lista e carrega (upsert por doc_type) os comprovativos legais de onboarding de uma escola.
    Rota esperada pelo OnboardingTab.tsx: /api/v1/tenants/<school_id>/documents/
    """

    permission_classes = [IsPlatformAdminOrSchoolSecretary]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request, school_id):
        school = _get_authorized_school_or_403(request, school_id)
        docs = school.onboarding_documents.all()
        serializer = OnboardingDocumentSerializer(docs, many=True, context={'request': request})
        return Response(serializer.data)

    def post(self, request, school_id):
        school = _get_authorized_school_or_403(request, school_id)
        serializer = OnboardingDocumentSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)

        doc_type = serializer.validated_data['doc_type']
        uploaded_file = serializer.validated_data['file']

        existing = OnboardingDocument.objects.filter(school=school, doc_type=doc_type).first()
        if existing:
            # Remove ficheiro anterior do storage ao substituir o comprovativo
            if existing.file:
                existing.file.delete(save=False)
            existing.file = uploaded_file
            existing.status = OnboardingDocument.ReviewStatus.PENDING
            existing.review_notes = ''
            existing.verified_at = None
            existing.verified_by = None
            existing.save()
            doc = existing
            http_status = status.HTTP_200_OK
        else:
            doc = OnboardingDocument.objects.create(
                school=school,
                doc_type=doc_type,
                file=uploaded_file,
            )
            http_status = status.HTTP_201_CREATED

        output = OnboardingDocumentSerializer(doc, context={'request': request})
        return Response(output.data, status=http_status)


class SchoolOnboardingDocumentReviewView(APIView):
    """
    Permite à equipa operacional EduLink (PLATFORM_ADMIN) aprovar ou rejeitar
    documentos carregados no dossiê de onboarding.
    """

    permission_classes = [IsPlatformAdmin]

    def post(self, request, school_id, doc_id):
        doc = get_object_or_404(OnboardingDocument, id=doc_id, school_id=school_id)
        serializer = OnboardingDocumentReviewSerializer(doc, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        new_status = serializer.validated_data.get('status', doc.status)
        doc.status = new_status
        if 'review_notes' in serializer.validated_data:
            doc.review_notes = serializer.validated_data['review_notes']

        if new_status == OnboardingDocument.ReviewStatus.APPROVED:
            doc.verified_at = timezone.now()
            doc.verified_by = request.user
        else:
            doc.verified_at = None
            doc.verified_by = None

        doc.save()
        record_audit_log(
            actor=request.user,
            school=doc.school,
            action='DOCUMENT_APPROVED' if new_status == OnboardingDocument.ReviewStatus.APPROVED else 'DOCUMENT_REJECTED',
            target_type='OnboardingDocument',
            target_id=str(doc.id),
            summary=f"{doc.get_doc_type_display()} marcado como {doc.get_status_display()}.",
            metadata={'doc_type': doc.doc_type, 'review_notes': doc.review_notes},
        )
        output = OnboardingDocumentSerializer(doc, context={'request': request})
        return Response(output.data, status=status.HTTP_200_OK)


class SchoolOnboardingDocumentDownloadView(APIView):
    """
    Download autenticado de comprovativos legais (Alvará, NIF, BI do diretor, Mandato)
    a partir de storage privado, restrito à secretaria proprietária ou PLATFORM_ADMIN.
    """

    permission_classes = [IsPlatformAdminOrSchoolSecretary]

    def get(self, request, school_id, doc_id):
        school = _get_authorized_school_or_403(request, school_id)
        doc = get_object_or_404(OnboardingDocument, id=doc_id, school=school)
        if not doc.file or not doc.file.storage.exists(doc.file.name):
            return Response(
                {'detail': 'Ficheiro documental não encontrado no armazenamento privado.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        filename = Path(doc.file.name).name
        content_type, _ = mimetypes.guess_type(filename)
        response = FileResponse(
            doc.file.open('rb'),
            as_attachment=False,
            filename=filename,
            content_type=content_type or 'application/octet-stream',
        )
        response['X-Content-Type-Options'] = 'nosniff'
        response['Cache-Control'] = 'private, no-store'
        return response


class CloudIntegrationViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    """
    Gestão das credenciais encriptadas e estado de sincronização cloud, isolada por escola.
    """

    queryset = CloudIntegration.objects.all().select_related('school').order_by('school__name', 'provider', 'id')
    serializer_class = CloudIntegrationSerializer
    permission_classes = [IsPlatformAdminOrSchoolSecretary]
    filterset_fields = ['school', 'provider', 'sync_enabled', 'sync_status']


class TLSDomainCheckAPIView(APIView):
    """
    Endpoint interno consultado pelo Caddy `on_demand_tls` (`ask`) antes de emitir
    certificados SSL/TLS automáticos para domínios da plataforma, domínios `.edu.ao`
    e subdomínios de demonstração `{preview_slug}.edulink.ao`.
    """

    permission_classes = [AllowAny]

    def get(self, request):
        raw_domain = (request.query_params.get('domain') or '').strip().lower().rstrip('.')
        if not raw_domain or len(raw_domain) > 253 or ' ' in raw_domain:
            return Response({'allowed': False, 'reason': 'Domínio inválido.'}, status=status.HTTP_403_FORBIDDEN)

        platform_domains = {
            d.strip().lower().rstrip('.')
            for d in getattr(settings, 'EDULINK_PLATFORM_DOMAINS', [])
            if d
        }
        normalized = School.normalize_host(raw_domain)
        if raw_domain in platform_domains or (normalized and normalized in platform_domains):
            return Response({'allowed': True, 'domain': raw_domain, 'kind': 'platform'})

        school = School.resolve_by_host(raw_domain)
        if school:
            kind = 'school_domain' if school.domain and normalized == school.domain else 'school_preview'
            return Response({
                'allowed': True,
                'domain': raw_domain,
                'school_id': str(school.id),
                'kind': kind,
            })

        return Response({'allowed': False, 'domain': raw_domain}, status=status.HTTP_403_FORBIDDEN)


class SchoolLogoView(APIView):
    """
    Entrega pública segura (GET) e carregamento autenticado (POST/DELETE) do logótipo
    institucional (.png, .jpg, .jpeg, .webp) para renderização no site escolar e PWA.
    """

    parser_classes = [MultiPartParser, FormParser]

    def get_permissions(self):
        if self.request.method == 'GET':
            return [AllowAny()]
        return [IsPlatformAdminOrSchoolSecretary()]

    @staticmethod
    def _is_valid_image_bytes(uploaded_file) -> bool:
        pos = uploaded_file.tell() if hasattr(uploaded_file, 'tell') else 0
        head = uploaded_file.read(16)
        if hasattr(uploaded_file, 'seek'):
            uploaded_file.seek(pos)
        if head.startswith(b'\x89PNG\r\n\x1a\n'):
            return True
        if head.startswith(b'\xff\xd8\xff'):
            return True
        if head[:4] == b'RIFF' and head[8:12] == b'WEBP':
            return True
        return False

    def get(self, request, school_id):
        school = get_object_or_404(School, id=school_id)
        if not school.logo_file or not school.logo_file.storage.exists(school.logo_file.name):
            return Response({'detail': 'Logótipo não encontrado.'}, status=status.HTTP_404_NOT_FOUND)

        filename = Path(school.logo_file.name).name
        content_type, _ = mimetypes.guess_type(filename)
        response = FileResponse(
            school.logo_file.open('rb'),
            as_attachment=False,
            filename=filename,
            content_type=content_type or 'image/png',
        )
        response['X-Content-Type-Options'] = 'nosniff'
        response['Cache-Control'] = 'public, max-age=86400'
        return response

    def post(self, request, school_id):
        school = _get_authorized_school_or_403(request, school_id)
        uploaded = request.FILES.get('logo') or request.FILES.get('file')
        if not uploaded:
            return Response({'detail': 'Envie o ficheiro de imagem no campo logo.'}, status=status.HTTP_400_BAD_REQUEST)
        if uploaded.size > 2 * 1024 * 1024:
            return Response({'detail': 'O logótipo excede o limite de 2 MB.'}, status=status.HTTP_400_BAD_REQUEST)

        ext = Path(uploaded.name or '').suffix.lower().lstrip('.')
        if ext not in {'png', 'jpg', 'jpeg', 'webp'} or not self._is_valid_image_bytes(uploaded):
            return Response(
                {'detail': 'Formato inválido. Utilize uma imagem PNG, JPG ou WebP válida.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if school.logo_file:
            school.logo_file.delete(save=False)

        school.logo_file = uploaded
        school.logo_url = f'/api/v1/tenants/{school.id}/logo/?v={int(timezone.now().timestamp())}'
        school.save(update_fields=['logo_file', 'logo_url', 'updated_at'])
        return Response(SchoolSerializer(school, context={'request': request}).data, status=status.HTTP_200_OK)

    def delete(self, request, school_id):
        school = _get_authorized_school_or_403(request, school_id)
        if school.logo_file:
            school.logo_file.delete(save=False)
            school.logo_file = None
        school.logo_url = None
        school.save(update_fields=['logo_file', 'logo_url', 'updated_at'])
        return Response({'detail': 'Logótipo removido.'}, status=status.HTTP_200_OK)


class DemoLeadViewSet(ActionScopedThrottleMixin, viewsets.ModelViewSet):
    """
    Captura pública de pedidos de demonstração comercial (POST AllowAny)
    e gestão/acompanhamento restrito à equipa EduLink (PLATFORM_ADMIN).
    """

    queryset = DemoLead.objects.all()
    action_throttle_scopes = {'create': 'public_lead'}

    def get_permissions(self):
        if self.action == 'create':
            return [AllowAny()]
        return [IsPlatformAdmin()]

    def get_serializer_class(self):
        if self.action == 'create':
            return DemoLeadPublicSerializer
        return DemoLeadSerializer


class PlatformAuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    """Histórico imutável de auditoria operacional restrito ao PLATFORM_ADMIN."""

    queryset = PlatformAuditLog.objects.select_related('school', 'actor').all()
    serializer_class = PlatformAuditLogSerializer
    permission_classes = [IsPlatformAdmin]
    filterset_fields = ['school', 'action', 'target_type']
    search_fields = ['actor_email', 'school_name', 'summary', 'target_id']


class SystemHealthAPIView(APIView):
    """Telemetria operacional (BD, Redis, Storage privado, Beat e filas) para o Backoffice /ops."""

    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        import os
        import time
        from django.db import connection
        from apps.billing.models import KwanzaPayment
        from apps.erp_sync.models import ERPConnection

        db_ok = False
        db_latency_ms = None
        db_error = ''
        t0 = time.monotonic()
        try:
            connection.ensure_connection()
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
                cursor.fetchone()
            db_ok = True
            db_latency_ms = round((time.monotonic() - t0) * 1000, 1)
        except Exception as exc:
            db_error = str(exc)[:200]

        broker_url = getattr(settings, 'CELERY_BROKER_URL', '')
        redis_status = 'not_configured'
        redis_error = ''
        if broker_url.startswith('redis://') or broker_url.startswith('rediss://'):
            try:
                import redis

                client = redis.from_url(broker_url, socket_connect_timeout=1.5, socket_timeout=1.5)
                client.ping()
                redis_status = 'ok'
            except Exception as exc:
                redis_status = 'error'
                redis_error = str(exc)[:200]

        private_root = str(getattr(settings, 'PRIVATE_STORAGE_ROOT', ''))
        storage_writable = False
        try:
            os.makedirs(private_root, exist_ok=True)
            storage_writable = os.access(private_root, os.W_OK)
        except Exception:
            storage_writable = False

        return Response({
            'debug_mode': bool(settings.DEBUG),
            'database': {
                'status': 'ok' if db_ok else 'error',
                'latency_ms': db_latency_ms,
                'error': db_error,
            },
            'redis': {
                'status': redis_status,
                'error': redis_error,
            },
            'private_storage': {
                'status': 'ok' if storage_writable else 'error',
                'writable': storage_writable,
            },
            'celery_beat_tasks': list(getattr(settings, 'CELERY_BEAT_SCHEDULE', {}).keys()),
            'queues': {
                'pending_documents': OnboardingDocument.objects.filter(
                    status=OnboardingDocument.ReviewStatus.PENDING
                ).count(),
                'pending_iban_proofs': KwanzaPayment.objects.filter(
                    payment_method=KwanzaPayment.Method.BANK_TRANSFER,
                    status=KwanzaPayment.Status.PENDING,
                )
                .exclude(transfer_proof='')
                .count(),
                'new_demo_leads': DemoLead.objects.filter(status=DemoLead.Status.NEW).count(),
                'cloud_integration_errors': CloudIntegration.objects.filter(
                    sync_enabled=True,
                    sync_status=CloudIntegration.SyncStatus.ERROR,
                ).count(),
                'erp_connection_errors': ERPConnection.objects.filter(
                    is_active=True,
                    last_sync_status=ERPConnection.SyncStatus.ERROR,
                ).count(),
            },
        })