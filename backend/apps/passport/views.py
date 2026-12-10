from urllib.parse import quote
import uuid

from django.conf import settings
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import (
    IsPlatformAdminOrSchoolSecretary,
    TenantScopedMixin,
    get_user_profile,
    is_platform_admin,
)
from apps.directory.models import AcademicUser
from apps.tenants.models import School
from .models import GlobalVerifierApplication
from .serializers import GlobalVerifierApplicationSerializer
from .services.jwt_signer import generate_passport_token, verify_passport_token


def build_institution_dossier(school: School) -> dict:
    dns_config = getattr(school, 'dns_config', None)
    dns_status = dns_config.registrar_status if dns_config else school.dns_status
    students_count = school.academic_users.filter(role=AcademicUser.Role.STUDENT, is_active=True).count()
    teachers_count = school.academic_users.filter(role=AcademicUser.Role.TEACHER, is_active=True).count()
    effective_host = school.effective_site_host
    official_domain = school.domain

    return {
        'institution_name': school.name,
        'institution_type': school.institution_type,
        'institution_type_label': school.get_institution_type_display(),
        'is_canva_k12_eligible': school.is_canva_k12_eligible,
        'domain': official_domain,
        'preview_slug': school.preview_slug,
        'effective_site_host': effective_host,
        'official_website': f'https://{effective_host}',
        'privacy_policy_url': f'https://{effective_host}/privacidade',
        'country': 'AO',
        'province': school.province,
        'municipality': school.municipality,
        'nif': school.nif,
        'alvara_med_mescti': school.alvara_med_mescti,
        'contact_email': school.contact_email,
        'apd_notified': school.apd_notified,
        'apd_dossier_number': school.apd_dossier_number,
        'dns_status': dns_status,
        'active_students': students_count,
        'active_teachers': teachers_count,
        'email_domain_pattern': f'*@{official_domain}' if official_domain else None,
        'passport_verification_endpoint': '/api/v1/passport/verify/',
    }


class IssuePassportTokenAPIView(APIView):
    """
    Gera o token JWT assinado para o QR Code do Cartão Académico Digital,
    devolvendo os metadados de identidade visual e elegibilidade da escola.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        profile = get_user_profile(request.user)
        if not profile:
            raise PermissionDenied('Perfil de acesso não encontrado.')

        requested_user_id = request.data.get('user_id')

        if profile.role in ('STUDENT', 'TEACHER'):
            if not profile.academic_user_id:
                return Response(
                    {'detail': 'Conta sem registo académico associado.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if requested_user_id and str(requested_user_id) != str(profile.academic_user_id):
                raise PermissionDenied('Não tem permissão para emitir o cartão de outro utilizador.')
            user = AcademicUser.objects.filter(id=profile.academic_user_id).select_related('school').first()
        else:
            if not requested_user_id:
                return Response({'detail': 'user_id é obrigatório.'}, status=status.HTTP_400_BAD_REQUEST)
            try:
                parsed_req_id = uuid.UUID(str(requested_user_id))
            except (TypeError, ValueError):
                return Response({'detail': 'user_id inválido (UUID esperado).'}, status=status.HTTP_400_BAD_REQUEST)
            user = AcademicUser.objects.filter(id=parsed_req_id).select_related('school').first()
            if not user:
                return Response({'detail': 'Utilizador não encontrado.'}, status=status.HTTP_404_NOT_FOUND)
            if not is_platform_admin(request.user) and str(user.school_id) != str(profile.school_id):
                raise PermissionDenied('Não tem permissão para emitir cartões noutra escola.')

        if not user:
            return Response({'detail': 'Utilizador não encontrado.'}, status=status.HTTP_404_NOT_FOUND)

        if not user.school.is_active:
            return Response(
                {'detail': 'A instituição associada encontra-se inativa na plataforma EduLink.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not user.is_active:
            return Response(
                {'detail': 'O titular académico encontra-se inativo ou suspenso no directório.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        token = generate_passport_token(user)
        base_url = getattr(settings, 'EDULINK_PUBLIC_BASE_URL', 'http://localhost:3000').rstrip('/')
        verification_url = f'{base_url}/verify?token={quote(token, safe="")}'

        return Response({
            'user_id': str(user.id),
            'full_name': user.full_name,
            'role': user.role,
            'institutional_email': user.institutional_email,
            'school_name': user.school.name,
            'school_domain': user.school.domain or user.school.effective_site_host,
            'school_primary_color': user.school.primary_color,
            'school_logo_url': user.school.effective_logo_url,
            'institution_type': user.school.institution_type,
            'is_canva_k12_eligible': user.school.is_canva_k12_eligible,
            'token': token,
            'verification_url': verification_url,
            'qr_payload': token,
        })


class VerifyPassportAPIView(APIView):
    """
    Endpoint público de verificação de QR Code para portarias, parceiros locais e SheerID.
    """

    permission_classes = [AllowAny]
    throttle_scope = 'passport_verify'

    def get(self, request):
        token = request.query_params.get('token', '').strip()
        if not token:
            return Response(
                {'is_valid': False, 'error': 'Parâmetro token não fornecido.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        result = verify_passport_token(token)
        if not result.get('is_valid'):
            return Response(result, status=status.HTTP_400_BAD_REQUEST)

        return Response(result, status=status.HTTP_200_OK)


class InstitutionDossierPublicAPIView(APIView):
    """
    Endpoint público de transparência institucional para auditoria por SheerID,
    UNiDAYS e GitHub Education Campus. Aceita domínio oficial ou subdomínio de demonstração.
    """

    permission_classes = [AllowAny]
    throttle_scope = 'passport_verify'

    def get(self, request):
        domain = (request.query_params.get('domain') or '').strip()
        school = School.resolve_by_host(domain) if domain else None
        if not school:
            return Response(
                {'detail': 'Instituição não encontrada para este domínio.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(build_institution_dossier(school), status=status.HTTP_200_OK)


class GlobalVerifierApplicationViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    """
    Gestão de candidaturas da instituição à SheerID, UNiDAYS e GitHub Education.
    """

    queryset = GlobalVerifierApplication.objects.select_related('school').all()
    serializer_class = GlobalVerifierApplicationSerializer
    permission_classes = [IsPlatformAdminOrSchoolSecretary]
    filterset_fields = ['school', 'verifier', 'status']

    @action(detail=True, methods=['post'], url_path='prepare-packet')
    def prepare_packet(self, request, pk=None):
        app = self.get_object()
        school = app.school
        dossier = build_institution_dossier(school)

        has_official_edu_ao = bool(school.domain and school.domain.endswith('.edu.ao'))
        checks = {
            'official_edu_ao_domain': has_official_edu_ao,
            'alvara_med_mescti_present': bool(school.alvara_med_mescti),
            'dns_active': dossier['dns_status'] in ('ACTIVE', 'APPROVED'),
            'apd_notified': school.apd_notified,
            'has_active_academic_users': (dossier['active_students'] + dossier['active_teachers']) > 0,
        }
        snapshot = {
            'checks': checks,
            'ready_for_submission': checks['official_edu_ao_domain'] and checks['alvara_med_mescti_present'],
            'institution_dossier': dossier,
        }
        app.official_website_url = app.official_website_url or dossier['official_website']
        app.readiness_snapshot = snapshot
        if app.status == GlobalVerifierApplication.Status.NOT_STARTED and snapshot['ready_for_submission']:
            app.status = GlobalVerifierApplication.Status.DOSSIER_READY
        app.save(update_fields=['official_website_url', 'readiness_snapshot', 'status'])

        return Response(self.get_serializer(app).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='export-packet')
    def export_packet(self, request, pk=None):
        """Exporta um pacote ZIP oficial (dossier.json + resumo HTML + comprovativos legais)."""
        import io
        import json
        import zipfile
        from pathlib import Path
        from django.http import HttpResponse
        from django.utils.html import escape
        from django.utils.text import slugify

        app = self.get_object()
        school = app.school
        dossier = build_institution_dossier(school)

        summary_html = f"""<!DOCTYPE html>
<html lang="pt-AO">
<head><meta charset="utf-8"><title>Dossiê {escape(app.verifier)} — {escape(school.name)}</title></head>
<body style="font-family:system-ui,sans-serif;max-width:760px;margin:24px auto;padding:24px;color:#1c1917;line-height:1.6;">
  <h1>Pacote de Acreditação Académica — {escape(app.get_verifier_display())}</h1>
  <p><strong>Instituição:</strong> {escape(school.name)}</p>
  <p><strong>NIF:</strong> {escape(school.nif)} &middot; <strong>Alvará MED/MESCTI:</strong> {escape(school.alvara_med_mescti)}</p>
  <p><strong>Domínio Oficial:</strong> {escape(school.domain or 'Modo demonstração (sem domínio definitivo)')}</p>
  <p><strong>Website Institucional:</strong> {escape(dossier['official_website'])}</p>
  <p><strong>Política de Privacidade (APD):</strong> {escape(dossier['privacy_policy_url'])}</p>
  <p><strong>Processo APD:</strong> {escape(school.apd_dossier_number or 'Pendente')}</p>
  <p><strong>Estudantes Ativos:</strong> {dossier['active_students']} &middot; <strong>Docentes Ativos:</strong> {dossier['active_teachers']}</p>
</body>
</html>"""

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as zf:
            zf.writestr('dossier.json', json.dumps(dossier, ensure_ascii=False, indent=2))
            zf.writestr('resumo_acreditacao.html', summary_html)
            for doc in school.onboarding_documents.all():
                if not doc.file:
                    continue
                try:
                    if doc.file.storage.exists(doc.file.name):
                        with doc.file.open('rb') as fh:
                            fname = f"documentos/{doc.doc_type.lower()}_{Path(doc.file.name).name}"
                            zf.writestr(fname, fh.read())
                except Exception:
                    continue

        slug = slugify(school.effective_site_host) or str(school.id)[:8]
        response = HttpResponse(buf.getvalue(), content_type='application/zip')
        response['Content-Disposition'] = (
            f'attachment; filename="pacote-{app.verifier.lower()}-{slug}.zip"'
        )
        return response