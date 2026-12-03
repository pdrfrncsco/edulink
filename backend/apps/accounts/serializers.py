from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.db import transaction
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import UserProfile
from apps.accounts.services.keycloak_service import sync_academic_password_to_keycloak
from apps.core.notifications import _public_base_url, send_password_reset_email
from apps.core.permissions import get_user_profile
from apps.directory.models import AcademicUser

User = get_user_model()


def build_user_payload(user, profile: UserProfile | None = None) -> dict:
    profile = profile if profile is not None else get_user_profile(user)
    school = profile.school if profile else None
    academic_user = profile.academic_user if profile else None
    latest_enrollment = (
        academic_user.enrollments.order_by('-created_at').first() if academic_user else None
    )

    if profile:
        role = profile.role
    elif user.is_superuser:
        role = UserProfile.Role.PLATFORM_ADMIN
    else:
        role = UserProfile.Role.SCHOOL_SECRETARY

    return {
        'id': user.id,
        'username': user.username,
        'email': user.email,
        'full_name': f'{user.first_name} {user.last_name}'.strip() or user.username,
        'role': role,
        'school_id': str(school.id) if school else None,
        'school_name': school.name if school else None,
        'school_domain': (school.domain or school.effective_site_host) if school else None,
        'school_official_domain': school.domain if school else None,
        'school_preview_slug': school.preview_slug if school else None,
        'school_primary_color': school.primary_color if school else '#0D9488',
        'school_logo_url': school.effective_logo_url if school else None,
        'school_is_active': school.is_active if school else None,
        'institution_type': school.institution_type if school else None,
        'is_canva_k12_eligible': school.is_canva_k12_eligible if school else None,
        'enable_erp_sync': school.enable_erp_sync if school else False,
        'enable_benefits_club': school.enable_benefits_club if school else False,
        'enable_online_payments': school.enable_online_payments if school else False,
        'academic_user': {
            'id': str(academic_user.id),
            'full_name': academic_user.full_name,
            'role': academic_user.role,
            'institutional_email': academic_user.institutional_email,
            'bi_or_student_id': academic_user.bi_or_student_id,
            'is_active': academic_user.is_active,
            'academic_year': latest_enrollment.academic_year if latest_enrollment else None,
            'grade_class': latest_enrollment.grade_class if latest_enrollment else None,
            'enrollment_status': latest_enrollment.status if latest_enrollment else None,
        } if academic_user else None,
    }


def issue_jwt_pair_for_user(user) -> dict:
    refresh = RefreshToken.for_user(user)
    profile = get_user_profile(user)
    role = (
        profile.role
        if profile
        else (UserProfile.Role.PLATFORM_ADMIN if user.is_superuser else UserProfile.Role.SCHOOL_SECRETARY)
    )
    refresh['role'] = role
    refresh['school_id'] = str(profile.school_id) if (profile and profile.school_id) else None
    return {
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user': build_user_payload(user, profile=profile),
    }


class LoginSerializer(serializers.Serializer):
    email = serializers.CharField(max_length=255)
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        identifier = attrs['email'].strip().lower()
        password = attrs['password']

        user_obj = User.objects.filter(email__iexact=identifier).first() or User.objects.filter(
            username__iexact=identifier
        ).first()
        if not user_obj:
            raise serializers.ValidationError({'detail': 'Credenciais inválidas.'})

        user = authenticate(username=user_obj.username, password=password)
        if not user or not user.is_active:
            raise serializers.ValidationError({'detail': 'Credenciais inválidas ou conta inativa.'})

        attrs['user'] = user
        return attrs


class RegisterSecretarySerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=255)
    email = serializers.EmailField()
    password = serializers.CharField(min_length=8, write_only=True)

    def validate_email(self, value):
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists() or User.objects.filter(username__iexact=email).exists():
            raise serializers.ValidationError('Já existe uma conta registada com este e-mail.')
        return email

    @transaction.atomic
    def create(self, validated_data):
        full_name = validated_data['full_name'].strip()
        parts = full_name.split(None, 1)
        first_name = parts[0] if parts else ''
        last_name = parts[1] if len(parts) > 1 else ''
        email = validated_data['email']

        user = User.objects.create_user(
            username=email,
            email=email,
            password=validated_data['password'],
            first_name=first_name,
            last_name=last_name,
        )
        UserProfile.objects.create(
            user=user,
            role=UserProfile.Role.SCHOOL_SECRETARY,
            school=None,
        )
        return user


class ActivateAcademicAccountSerializer(serializers.Serializer):
    institutional_email = serializers.EmailField()
    bi_or_student_id = serializers.CharField(max_length=50)
    password = serializers.CharField(min_length=8, write_only=True)

    def validate(self, attrs):
        email = attrs['institutional_email'].strip().lower()
        bi_id = attrs['bi_or_student_id'].strip()

        academic_user = AcademicUser.objects.select_related('school').filter(
            institutional_email__iexact=email,
            bi_or_student_id__iexact=bi_id,
        ).first()
        if not academic_user:
            raise serializers.ValidationError(
                {'detail': 'Não foi encontrado nenhum registo com este e-mail institucional e BI/Processo.'}
            )
        if not academic_user.school.is_active:
            raise serializers.ValidationError(
                {'detail': 'A instituição associada encontra-se inativa. Contacte a secretaria.'}
            )
        if not academic_user.is_active:
            raise serializers.ValidationError(
                {'detail': 'A sua conta académica encontra-se inativa. Contacte a secretaria.'}
            )
        if hasattr(academic_user, 'account_profile') and academic_user.account_profile is not None:
            raise serializers.ValidationError(
                {'detail': 'Esta conta académica já foi ativada. Utilize o formulário de entrada.'}
            )
        if User.objects.filter(username__iexact=email).exists() or User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError({'detail': 'Já existe uma credencial associada a este e-mail.'})

        attrs['academic_user'] = academic_user
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        academic_user = validated_data['academic_user']
        parts = academic_user.full_name.strip().split(None, 1)
        first_name = parts[0] if parts else ''
        last_name = parts[1] if len(parts) > 1 else ''
        email = academic_user.institutional_email.lower()
        raw_password = validated_data['password']

        user = User.objects.create_user(
            username=email,
            email=email,
            password=raw_password,
            first_name=first_name,
            last_name=last_name,
        )
        role = (
            UserProfile.Role.TEACHER
            if academic_user.role == AcademicUser.Role.TEACHER
            else UserProfile.Role.STUDENT
        )
        UserProfile.objects.create(
            user=user,
            role=role,
            school=academic_user.school,
            academic_user=academic_user,
        )
        transaction.on_commit(
            lambda: sync_academic_password_to_keycloak(academic_user, raw_password)
        )
        return user


class AdminUserProfileSerializer(serializers.ModelSerializer):
    """Gestão de perfis e vínculos escola/papel exclusiva do Administrador da Plataforma."""

    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    full_name = serializers.SerializerMethodField()
    user_is_active = serializers.BooleanField(source='user.is_active')
    school_name = serializers.CharField(source='school.name', read_only=True)
    school_domain = serializers.CharField(source='school.domain', read_only=True)
    school_effective_host = serializers.CharField(source='school.effective_site_host', read_only=True)

    class Meta:
        model = UserProfile
        fields = [
            'id',
            'username',
            'email',
            'full_name',
            'role',
            'school',
            'school_name',
            'school_domain',
            'school_effective_host',
            'user_is_active',
            'created_at',
        ]
        read_only_fields = ['id', 'username', 'email', 'full_name', 'created_at']

    def get_full_name(self, obj):
        return f'{obj.user.first_name} {obj.user.last_name}'.strip() or obj.user.username

    def update(self, instance, validated_data):
        req = self.context.get('request')
        is_self = bool(req and req.user and req.user.id == instance.user_id)

        if is_self and 'role' in validated_data and validated_data['role'] != instance.role:
            raise serializers.ValidationError({'role': 'Não pode alterar o seu próprio papel de administrador.'})

        user_data = validated_data.pop('user', None)
        if user_data is not None and 'is_active' in user_data:
            if is_self and not user_data['is_active']:
                raise serializers.ValidationError({'user_is_active': 'Não pode desativar a sua própria conta.'})
            instance.user.is_active = user_data['is_active']
            instance.user.save(update_fields=['is_active'])

        return super().update(instance, validated_data)


class PasswordResetRequestSerializer(serializers.Serializer):
    """Solicita redefinição de palavra-passe sem enumerar contas existentes."""

    email = serializers.EmailField()
    next_path = serializers.ChoiceField(
        choices=['/admin', '/portal', '/ops'],
        required=False,
        default='/portal',
    )

    def save(self):
        identifier = self.validated_data['email'].strip().lower()
        next_path = self.validated_data.get('next_path') or '/portal'

        user = (
            User.objects.filter(email__iexact=identifier, is_active=True).first()
            or User.objects.filter(username__iexact=identifier, is_active=True).first()
        )
        delivery_email = identifier

        if not user:
            profile = (
                UserProfile.objects.select_related('user', 'academic_user')
                .filter(academic_user__personal_email__iexact=identifier, user__is_active=True)
                .first()
            )
            if profile:
                user = profile.user
                delivery_email = profile.academic_user.personal_email or profile.user.email

        if not user:
            return {'dispatched': False}

        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        reset_url = f"{_public_base_url()}{next_path}?uid={uid}&token={token}"
        send_password_reset_email(user, reset_url, to_email=delivery_email)
        return {'dispatched': True}


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Valida uid/token Django e define a nova palavra-passe do utilizador."""

    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(min_length=8, write_only=True)

    def validate(self, attrs):
        try:
            user_id = force_str(urlsafe_base64_decode(attrs['uid']))
            user = User.objects.filter(pk=user_id, is_active=True).first()
        except (TypeError, ValueError, OverflowError):
            user = None

        if not user or not default_token_generator.check_token(user, attrs['token']):
            raise serializers.ValidationError(
                {'detail': 'Este link de redefinição é inválido ou já expirou. Solicite um novo pedido.'}
            )

        validate_password(attrs['new_password'], user=user)
        attrs['user'] = user
        return attrs

    @transaction.atomic
    def save(self):
        user = self.validated_data['user']
        new_password = self.validated_data['new_password']
        user.set_password(new_password)
        user.save(update_fields=['password'])

        profile = get_user_profile(user)
        if profile and profile.academic_user_id:
            academic_user = profile.academic_user
            transaction.on_commit(
                lambda: sync_academic_password_to_keycloak(academic_user, new_password)
            )
        return user