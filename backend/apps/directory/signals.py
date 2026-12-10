from django.conf import settings
from django.db import transaction
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from .models import Enrollment


@receiver(pre_save, sender=Enrollment)
def track_enrollment_status_change(sender, instance, **kwargs):
    """Guarda o estado anterior da matrícula antes da persistência."""
    if instance.pk:
        try:
            previous = Enrollment.objects.get(pk=instance.pk)
            instance._previous_status = previous.status
        except Enrollment.DoesNotExist:
            instance._previous_status = None
    else:
        instance._previous_status = None


REVOKED_STATUSES = {
    Enrollment.Status.SUSPENDED,
    Enrollment.Status.TRANSFERRED,
    Enrollment.Status.GRADUATED,
}


def _dispatch_after_commit(callback) -> None:
    if getattr(settings, 'CELERY_TASK_ALWAYS_EAGER', False):
        callback()
    else:
        transaction.on_commit(callback)


@receiver(post_save, sender=Enrollment)
def handle_enrollment_lifecycle(sender, instance, created, **kwargs):
    """
    Sincroniza o ciclo de vida da matrícula com a nuvem:
    - Transição para SUSPENDED / TRANSFERRED / GRADUATED -> revoga acessos e invalida QR Code.
    - Reativação para ACTIVE -> reativa conta local/login e re-sincroniza na nuvem.
    """
    previous_status = getattr(instance, '_previous_status', None)
    if previous_status == instance.status:
        return

    from apps.provisioning.tasks import revoke_user_cloud_access_task, sync_user_to_cloud_task

    user_id = str(instance.user_id)
    school_id = str(instance.school_id)

    if instance.status in REVOKED_STATUSES:
        reason = f'Matrícula alterada para {instance.get_status_display()}.'
        _dispatch_after_commit(
            lambda: revoke_user_cloud_access_task.delay(
                user_id=user_id,
                school_id=school_id,
                reason=reason,
            )
        )
    elif previous_status in REVOKED_STATUSES and instance.status == Enrollment.Status.ACTIVE:
        if not instance.user.is_active:
            instance.user.is_active = True
            instance.user.save(update_fields=['is_active'])
        profile = getattr(instance.user, 'account_profile', None)
        if profile and profile.user_id and not profile.user.is_active:
            profile.user.is_active = True
            profile.user.save(update_fields=['is_active'])
        _dispatch_after_commit(
            lambda: sync_user_to_cloud_task.delay(
                user_id=user_id,
                school_id=school_id,
            )
        )
