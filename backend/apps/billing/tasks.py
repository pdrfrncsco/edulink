import logging
from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.utils import timezone

from apps.billing.models import KwanzaPayment, SchoolSubscription
from apps.core.notifications import send_edulink_email
from apps.tenants.models import PlatformAuditLog
from apps.tenants.services.audit import record_audit_log

logger = logging.getLogger(__name__)


@shared_task
def expire_pending_kwanza_payments_task():
    """
    Expira intenções de pagamento PENDING antigas, preservando transferências IBAN
    que já tenham comprovativo submetido para reconciliação humana.
    """
    expiry_hours = int(getattr(settings, 'KWANZA_PAYMENT_EXPIRY_HOURS', 48))
    cutoff = timezone.now() - timedelta(hours=expiry_hours)

    stale_qs = KwanzaPayment.objects.filter(
        status=KwanzaPayment.Status.PENDING,
        created_at__lt=cutoff,
    )
    expired_ids = [
        p.id
        for p in stale_qs
        if not (p.payment_method == KwanzaPayment.Method.BANK_TRANSFER and bool(p.transfer_proof))
    ]

    if expired_ids:
        KwanzaPayment.objects.filter(id__in=expired_ids).update(status=KwanzaPayment.Status.EXPIRED)
        logger.info('Expirados %s pagamentos pendentes com mais de %sh.', len(expired_ids), expiry_hours)

    return {'expired_payments': len(expired_ids)}


@shared_task
def send_subscription_renewal_reminders_task():
    """
    Envia avisos de renovação para subscrições anuais ativas prestes a expirar (ou vencidas),
    deduplicando alertas nos últimos 7 dias via PlatformAuditLog.
    """
    now = timezone.now()
    notice_days = int(getattr(settings, 'SUBSCRIPTION_RENEWAL_NOTICE_DAYS', 30))
    horizon = now + timedelta(days=notice_days)
    dedup_cutoff = now - timedelta(days=7)

    candidates = (
        SchoolSubscription.objects.select_related('school')
        .filter(
            status=SchoolSubscription.Status.ACTIVE,
            expires_at__isnull=False,
            expires_at__lte=horizon,
        )
        .exclude(plan_code=SchoolSubscription.PlanCode.SETUP_DIGITAL)
    )

    reminded = 0
    skipped_recent = 0

    for sub in candidates:
        already_reminded = PlatformAuditLog.objects.filter(
            action='SUBSCRIPTION_RENEWAL_REMINDER',
            target_id=str(sub.id),
            created_at__gte=dedup_cutoff,
        ).exists()
        if already_reminded:
            skipped_recent += 1
            continue

        recipient = (sub.school.contact_email or '').strip()
        if not recipient:
            continue

        days_left = (sub.expires_at - now).days
        if days_left <= 0:
            subject = f"[{sub.school.name}] Subscrição EduLink vencida — regularização"
            status_line = f"A subscrição {sub.get_plan_code_display()} venceu em {sub.expires_at:%d/%m/%Y}."
        else:
            subject = f"[{sub.school.name}] Renovação EduLink em {days_left} dia(s)"
            status_line = (
                f"A subscrição {sub.get_plan_code_display()} expira em {sub.expires_at:%d/%m/%Y} "
                f"({days_left} dia(s) restantes)."
            )

        base_url = getattr(settings, 'EDULINK_PUBLIC_BASE_URL', 'http://localhost:3000').rstrip('/')
        text_body = (
            f"Exma. Direção / Secretaria da {sub.school.name},\n\n"
            f"{status_line}\n"
            f"Valor de renovação: {sub.annual_price_aoa} AOA.\n"
            f"Aceda ao painel de faturação em {base_url}/admin para gerar a referência Multicaixa/IBAN.\n\n"
            f"Equipa EduLink Angola"
        )
        try:
            send_edulink_email(subject=subject, to_emails=[recipient], text_body=text_body)
            record_audit_log(
                school=sub.school,
                action='SUBSCRIPTION_RENEWAL_REMINDER',
                target_type='SchoolSubscription',
                target_id=str(sub.id),
                summary=status_line,
                metadata={'days_left': days_left, 'recipient': recipient},
            )
            reminded += 1
        except Exception as exc:
            logger.warning('Falha ao enviar lembrete de subscrição %s: %s', sub.id, exc)

    return {'reminded': reminded, 'skipped_recent': skipped_recent}
