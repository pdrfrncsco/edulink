import logging
from apps.tenants.models.audit_log import PlatformAuditLog

logger = logging.getLogger(__name__)


def record_audit_log(
    *,
    actor=None,
    school=None,
    action: str,
    target_type: str,
    target_id: str = '',
    summary: str,
    metadata: dict | None = None,
):
    """Regista uma ação sensível na consola administrativa EduLink sem quebrar a transação por falha de log."""
    try:
        actor_email = ''
        if actor and getattr(actor, 'is_authenticated', False):
            actor_email = getattr(actor, 'email', '') or getattr(actor, 'username', '')

        return PlatformAuditLog.objects.create(
            actor=actor if (actor and getattr(actor, 'is_authenticated', False)) else None,
            actor_email=actor_email[:255],
            school=school,
            school_name=(school.name[:255] if school else ''),
            action=action[:64],
            target_type=target_type[:64],
            target_id=str(target_id)[:64],
            summary=summary[:500],
            metadata=metadata or {},
        )
    except Exception as exc:
        logger.warning('Falha ao gravar PlatformAuditLog (%s): %s', action, exc)
        return None
