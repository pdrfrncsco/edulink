import logging
from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.utils import timezone

from apps.accounts.models import UserProfile
from apps.core.notifications import send_edulink_email
from apps.tenants.models import CloudIntegration, PlatformAuditLog
from apps.tenants.services.audit import record_audit_log

logger = logging.getLogger(__name__)


@shared_task
def alert_cloud_integration_errors_task():
    """
    Monitoriza integrações Google/Microsoft com `sync_status=ERROR` e notifica a escola e
    a equipa operacional EduLink, deduplicando alertas por 24 horas via PlatformAuditLog.
    """
    now = timezone.now()
    dedup_cutoff = now - timedelta(hours=24)

    failing = CloudIntegration.objects.select_related('school').filter(
        sync_enabled=True,
        sync_status=CloudIntegration.SyncStatus.ERROR,
        school__is_active=True,
    )

    ops_emails = list(
        UserProfile.objects.select_related('user')
        .filter(role=UserProfile.Role.PLATFORM_ADMIN, user__is_active=True)
        .exclude(user__email='')
        .values_list('user__email', flat=True)
    )
    configured_ops = (getattr(settings, 'EDULINK_OPS_ALERT_EMAIL', '') or '').strip()
    if configured_ops:
        ops_emails.append(configured_ops)

    alerted = 0
    skipped_recent = 0

    for integration in failing:
        already_alerted = PlatformAuditLog.objects.filter(
            action='CLOUD_INTEGRATION_ERROR_ALERT',
            target_id=str(integration.id),
            created_at__gte=dedup_cutoff,
        ).exists()
        if already_alerted:
            skipped_recent += 1
            continue

        recipients = list(
            dict.fromkeys(
                e.strip()
                for e in [integration.school.contact_email, *ops_emails]
                if e and e.strip()
            )
        )
        if not recipients:
            continue

        error_excerpt = (integration.last_error_message or 'Erro não detalhado.').strip()[:300]
        subject = f"[Alerta EduLink] Falha na integração {integration.get_provider_display()} — {integration.school.name}"
        text_body = (
            f"Foi detetada uma falha persistente na integração {integration.get_provider_display()} "
            f"da instituição {integration.school.name}.\n\n"
            f"Detalhe do erro:\n{error_excerpt}\n\n"
            f"Verifique as credenciais e o estado de sincronização na consola EduLink."
        )
        try:
            send_edulink_email(subject=subject, to_emails=recipients, text_body=text_body)
            record_audit_log(
                school=integration.school,
                action='CLOUD_INTEGRATION_ERROR_ALERT',
                target_type='CloudIntegration',
                target_id=str(integration.id),
                summary=f"Alerta de erro enviado para {integration.provider}: {error_excerpt[:180]}",
                metadata={'provider': integration.provider, 'recipients': recipients},
            )
            alerted += 1
        except Exception as exc:
            logger.warning('Falha ao enviar alerta CloudIntegration %s: %s', integration.id, exc)

    return {'alerted': alerted, 'skipped_recent': skipped_recent}
