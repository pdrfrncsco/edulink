from types import SimpleNamespace
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission


def get_user_profile(user):
    """
    Devolve o UserProfile associado ao utilizador autenticado.
    Superutilizadores Django sem perfil explícito atuam como PLATFORM_ADMIN.
    """
    if not user or not user.is_authenticated:
        return None
    profile = getattr(user, 'edulink_profile', None)
    if profile is not None:
        return profile
    if user.is_superuser:
        return SimpleNamespace(
            role='PLATFORM_ADMIN',
            school=None,
            school_id=None,
            academic_user=None,
            academic_user_id=None,
        )
    return None


def is_platform_admin(user) -> bool:
    profile = get_user_profile(user)
    return bool(profile and profile.role == 'PLATFORM_ADMIN')


class IsPlatformAdmin(BasePermission):
    """Permite acesso apenas ao Administrador Global da Plataforma EduLink."""
    message = 'Acesso exclusivo à Administração da Plataforma EduLink.'

    def has_permission(self, request, view):
        return is_platform_admin(request.user)


class IsPlatformAdminOrSchoolSecretary(BasePermission):
    """
    Permite acesso apenas a PLATFORM_ADMIN ou SCHOOL_SECRETARY autenticado.
    Estudantes e docentes não podem aceder aos endpoints administrativos.
    """
    message = 'Acesso restrito à Secretaria Escolar ou Administração EduLink.'

    def has_permission(self, request, view):
        profile = get_user_profile(request.user)
        if not profile:
            return False
        if profile.role == 'PLATFORM_ADMIN':
            return True
        return profile.role == 'SCHOOL_SECRETARY'


class TenantScopedMixin:
    """
    Isolamento estrito por school_id em ViewSets DRF:
    - PLATFORM_ADMIN vê todas as escolas.
    - SCHOOL_SECRETARY vê e manipula apenas registos da sua própria escola.
    """
    tenant_lookup_field = 'school_id'
    tenant_serializer_field = 'school'

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if is_platform_admin(user):
            return qs
        profile = get_user_profile(user)
        if not profile or not profile.school_id:
            return qs.none()
        return qs.filter(**{self.tenant_lookup_field: profile.school_id})

    def _validate_tenant_target(self, profile, target_obj) -> None:
        if target_obj is None:
            return
        if self.tenant_serializer_field == 'school':
            if str(target_obj.id) != str(profile.school_id):
                raise PermissionDenied('Não tem permissão para operar registos noutra escola.')
        elif self.tenant_serializer_field == 'domain_config':
            if str(target_obj.school_id) != str(profile.school_id):
                raise PermissionDenied('Não tem permissão para operar registos DNS noutra escola.')

    def perform_create(self, serializer):
        user = self.request.user
        if is_platform_admin(user):
            serializer.save()
            return
        profile = get_user_profile(user)
        if not profile or not profile.school_id:
            raise PermissionDenied('A sua conta de secretaria ainda não está associada a nenhuma escola.')

        provided = serializer.validated_data.get(self.tenant_serializer_field)
        self._validate_tenant_target(profile, provided)
        if self.tenant_serializer_field == 'school':
            serializer.save(school=profile.school)
        else:
            serializer.save()

    def perform_update(self, serializer):
        user = self.request.user
        if is_platform_admin(user):
            serializer.save()
            return
        profile = get_user_profile(user)
        if not profile or not profile.school_id:
            raise PermissionDenied('A sua conta de secretaria ainda não está associada a nenhuma escola.')

        provided = serializer.validated_data.get(self.tenant_serializer_field)
        self._validate_tenant_target(profile, provided)
        if self.tenant_serializer_field == 'school':
            serializer.save(school=profile.school)
        elif self.tenant_serializer_field == 'domain_config':
            serializer.save(domain_config=serializer.instance.domain_config)
        else:
            serializer.save()
