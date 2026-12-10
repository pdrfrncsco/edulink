from pathlib import Path

from django.utils.text import slugify
from rest_framework import serializers

from apps.core.uploads import validate_document_upload

from .models import (
    RESERVED_PREVIEW_SLUGS,
    CloudIntegration,
    DemoLead,
    OnboardingDocument,
    PlatformAuditLog,
    School,
    domain_validator,
)


class OnboardingDocumentSerializer(serializers.ModelSerializer):
    """Upload e listagem dos comprovativos legais exigidos para DNS.AO, Google, Microsoft e APD."""

    doc_type_label = serializers.CharField(source='get_doc_type_display', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    file_name = serializers.SerializerMethodField()
    download_path = serializers.SerializerMethodField()

    class Meta:
        model = OnboardingDocument
        fields = [
            'id',
            'school',
            'doc_type',
            'doc_type_label',
            'file',
            'file_name',
            'download_path',
            'status',
            'status_label',
            'review_notes',
            'verified_at',
            'verified_by',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'school',
            'file_name',
            'download_path',
            'status',
            'review_notes',
            'verified_at',
            'verified_by',
            'created_at',
            'updated_at',
        ]

    def get_file_name(self, obj) -> str:
        return Path(obj.file.name).name if obj.file else ''

    def get_download_path(self, obj) -> str:
        if not obj.id or not obj.school_id:
            return ''
        return f'/tenants/{obj.school_id}/documents/{obj.id}/download/'

    def to_representation(self, instance):
        data = super().to_representation(instance)
        download_path = self.get_download_path(instance)
        # Never expose raw filesystem or unauthenticated /media/ paths for private legal documents.
        data['file'] = f'/api/v1{download_path}' if download_path else ''
        return data

    def validate_file(self, value):
        ok, error_msg = validate_document_upload(value, max_bytes=10 * 1024 * 1024)
        if not ok:
            raise serializers.ValidationError(error_msg)
        return value


class OnboardingDocumentReviewSerializer(serializers.ModelSerializer):
    """Usado exclusivamente pela equipa EduLink (PLATFORM_ADMIN) para aprovar ou rejeitar documentos."""

    class Meta:
        model = OnboardingDocument
        fields = ['status', 'review_notes']

    def validate_status(self, value):
        if value not in OnboardingDocument.ReviewStatus.values:
            raise serializers.ValidationError('Estado de revisão inválido.')
        return value


class SchoolPublicSerializer(serializers.ModelSerializer):
    """
    Serializer público para o frontend Next.js renderizar o site institucional
    da escola ([domain] ou {preview_slug}.edulink.ao) e validar a acreditação.
    """

    effective_site_host = serializers.CharField(read_only=True)
    is_canva_k12_eligible = serializers.BooleanField(read_only=True)

    class Meta:
        model = School
        fields = [
            'id',
            'name',
            'institution_type',
            'preview_slug',
            'domain',
            'effective_site_host',
            'is_canva_k12_eligible',
            'alvara_med_mescti',
            'primary_color',
            'logo_url',
            'contact_email',
            'phone',
            'province',
            'municipality',
            'address',
            'about_text',
            'public_notices',
            'enrollment_calendar',
            'academic_programs',
            'apd_notified',
            'apd_dossier_number',
            'is_active',
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['logo_url'] = instance.effective_logo_url
        return data


def _normalize_site_items(
    value,
    *,
    field_label: str,
    required_key: str,
    allowed_fields: dict[str, int],
    max_items: int,
) -> list[dict]:
    if value is None:
        return []
    if not isinstance(value, list):
        raise serializers.ValidationError(f'{field_label} deve ser uma lista.')
    if len(value) > max_items:
        raise serializers.ValidationError(f'{field_label} aceita no máximo {max_items} itens.')
    cleaned = []
    for idx, entry in enumerate(value, start=1):
        if not isinstance(entry, dict):
            raise serializers.ValidationError(f'Item #{idx} de {field_label} inválido.')
        normalized = {}
        for key, max_len in allowed_fields.items():
            raw_val = entry.get(key, '')
            normalized[key] = (str(raw_val).strip() if raw_val is not None else '')[:max_len]
        if not normalized.get(required_key):
            raise serializers.ValidationError(
                f'Item #{idx} de {field_label} requer preenchimento de "{required_key}".'
            )
        cleaned.append(normalized)
    return cleaned


class SchoolSerializer(serializers.ModelSerializer):
    """Serializer administrativo com métricas operacionais, estado do dossiê e feature flags."""

    effective_site_host = serializers.CharField(read_only=True)
    is_canva_k12_eligible = serializers.BooleanField(read_only=True)
    total_students = serializers.SerializerMethodField()
    total_teachers = serializers.SerializerMethodField()
    active_integrations = serializers.SerializerMethodField()
    onboarding_documents = OnboardingDocumentSerializer(many=True, read_only=True)
    documents_uploaded_count = serializers.SerializerMethodField()
    documents_approved_count = serializers.SerializerMethodField()
    accreditation_readiness = serializers.SerializerMethodField()

    class Meta:
        model = School
        exclude = ['logo_file']

    _ADMIN_ONLY_FIELDS = (
        'is_active',
        'apd_notified',
        'apd_dossier_number',
        'dns_status',
        'google_status',
        'microsoft_status',
        'canva_status',
        'enable_erp_sync',
        'enable_benefits_club',
        'enable_online_payments',
    )

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get('request')
        from apps.core.permissions import is_platform_admin

        if not request or not is_platform_admin(request.user):
            for field_name in self._ADMIN_ONLY_FIELDS:
                if field_name in fields:
                    fields[field_name].read_only = True
        return fields

    def validate_logo_url(self, value):
        raw = (value or '').strip()
        if not raw:
            return ''
        from django.conf import settings as dj_settings

        allowed_prefixes = ('https://', '/media/', '/api/v1/')
        if dj_settings.DEBUG:
            allowed_prefixes = (*allowed_prefixes, 'http://')
        if not raw.startswith(allowed_prefixes):
            raise serializers.ValidationError(
                'O URL do logótipo deve utilizar HTTPS ou um caminho interno /media/.'
            )
        return raw

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['logo_url'] = instance.effective_logo_url
        return data

    def validate_public_notices(self, value):
        items = _normalize_site_items(
            value,
            field_label='Avisos públicos',
            required_key='title',
            allowed_fields={'title': 120, 'body': 800, 'published_at': 20, 'category': 20},
            max_items=12,
        )
        for item in items:
            if item['category'] not in ('AVISO', 'EVENTO', 'URGENTE'):
                item['category'] = 'AVISO'
        return items

    def validate_enrollment_calendar(self, value):
        return _normalize_site_items(
            value,
            field_label='Calendário de matrículas',
            required_key='phase',
            allowed_fields={'phase': 120, 'period': 80, 'audience': 120, 'notes': 300},
            max_items=12,
        )

    def validate_academic_programs(self, value):
        return _normalize_site_items(
            value,
            field_label='Oferta formativa',
            required_key='name',
            allowed_fields={'name': 120, 'level': 80, 'shift': 80, 'description': 400},
            max_items=20,
        )

    def get_total_students(self, obj):
        return obj.academic_users.filter(role='STUDENT').count()

    def get_total_teachers(self, obj):
        return obj.academic_users.filter(role='TEACHER').count()

    def get_active_integrations(self, obj):
        return [ci.provider for ci in obj.cloud_integrations.all() if ci.sync_enabled]

    def get_documents_uploaded_count(self, obj):
        return len(obj.onboarding_documents.all())

    def get_documents_approved_count(self, obj):
        return sum(
            1
            for doc in obj.onboarding_documents.all()
            if doc.status == OnboardingDocument.ReviewStatus.APPROVED
        )

    def get_accreditation_readiness(self, obj):
        from .services.readiness import compute_accreditation_readiness

        return compute_accreditation_readiness(obj)


class SchoolOnboardSerializer(serializers.ModelSerializer):
    """
    Serializer do Wizard de Onboarding em 4 passos.
    Permite criação imediata em modo demonstração ({preview_slug}.edulink.ao) com domínio opcional.
    """

    domain = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    preview_slug = serializers.CharField(required=False, allow_blank=True)
    logo_url = serializers.URLField(required=False, allow_blank=True, allow_null=True)

    class Meta:
        model = School
        fields = [
            'name',
            'institution_type',
            'nif',
            'alvara_med_mescti',
            'preview_slug',
            'domain',
            'primary_color',
            'logo_url',
            'director_external_email',
            'contact_email',
            'phone',
            'province',
            'municipality',
            'address',
            'about_text',
        ]

    def validate_domain(self, value):
        cleaned = School.normalize_host(value)
        if not cleaned:
            return None
        # Se a secretaria introduzir apenas o nome curto sem extensão, assume .edu.ao
        if '.' not in cleaned:
            cleaned = f'{cleaned}.edu.ao'
        domain_validator(cleaned)
        if School.objects.filter(domain=cleaned).exists():
            raise serializers.ValidationError('Já existe uma instituição registada com este domínio.')
        return cleaned

    def validate_preview_slug(self, value):
        cleaned = slugify((value or '').strip())[:63].strip('-')
        if not cleaned:
            return ''
        if cleaned in RESERVED_PREVIEW_SLUGS:
            raise serializers.ValidationError(
                f'O subdomínio "{cleaned}" é reservado pela infraestrutura EduLink.'
            )
        if School.objects.filter(preview_slug=cleaned).exists():
            raise serializers.ValidationError('Este endereço de demonstração já está a ser utilizado.')
        return cleaned

    def validate_logo_url(self, value):
        return value or None


class CloudIntegrationSerializer(serializers.ModelSerializer):
    credentials_payload = serializers.JSONField(
        write_only=True,
        required=False,
        help_text='JSON da Service Account (Google) ou credenciais App Registration (Microsoft)',
    )
    has_valid_credentials = serializers.BooleanField(read_only=True)

    class Meta:
        model = CloudIntegration
        fields = [
            'id',
            'school',
            'provider',
            'sync_enabled',
            'sync_status',
            'has_valid_credentials',
            'last_sync_at',
            'last_error_message',
            'credentials_payload',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['sync_status', 'has_valid_credentials', 'last_sync_at', 'last_error_message']

    def create(self, validated_data):
        credentials_payload = validated_data.pop('credentials_payload', None)
        instance = CloudIntegration(**validated_data)
        if credentials_payload:
            instance.set_credentials(credentials_payload)
        instance.save()
        return instance

    def update(self, instance, validated_data):
        credentials_payload = validated_data.pop('credentials_payload', None)
        if credentials_payload:
            instance.set_credentials(credentials_payload)
        return super().update(instance, validated_data)


class DemoLeadPublicSerializer(serializers.ModelSerializer):
    """Captura pública de pedidos de demonstração na Landing Page EduLink."""

    class Meta:
        model = DemoLead
        fields = ['id', 'director_name', 'school_name', 'phone', 'email', 'province', 'source', 'created_at']
        read_only_fields = ['id', 'created_at']


class DemoLeadSerializer(serializers.ModelSerializer):
    """Gestão comercial dos pedidos de demonstração no Backoffice /ops."""

    status_label = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = DemoLead
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']


class PlatformAuditLogSerializer(serializers.ModelSerializer):
    """Serializer read-only para o trilho de auditoria operacional do /ops."""

    class Meta:
        model = PlatformAuditLog
        fields = [
            'id',
            'actor_email',
            'school',
            'school_name',
            'action',
            'target_type',
            'target_id',
            'summary',
            'metadata',
            'created_at',
        ]
        read_only_fields = fields