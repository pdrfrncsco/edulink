import logging
from celery import shared_task

from apps.erp_sync.models import ERPConnection, ERPSyncEvent
from apps.erp_sync.services.polling import poll_erp_connection
from apps.erp_sync.services.processor import process_erp_event

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def process_erp_webhook_event_task(self, event_id: str):
    """Processa assincronamente um evento recebido de KLASSE, SysPortal ou Kacennu."""
    event = ERPSyncEvent.objects.select_related('connection', 'school').filter(id=event_id).first()
    if not event:
        logger.warning("ERPSyncEvent %s não encontrado.", event_id)
        return False

    processed = process_erp_event(event)
    return processed.processing_status


@shared_task(bind=True, max_retries=2, default_retry_delay=60)
def poll_erp_connection_task(self, connection_id: str):
    """Executa polling HTTP de uma ligação ERP escolar específica."""
    conn = ERPConnection.objects.select_related('school').filter(id=connection_id, is_active=True).first()
    if not conn or not conn.api_base_url:
        return {'status': 'skipped'}
    return poll_erp_connection(conn)


@shared_task
def poll_all_active_erps_task():
    """Tarefa agendada (Celery Beat) para sincronizar ERPs com `enable_erp_sync` ativo."""
    connections = ERPConnection.objects.select_related('school').filter(
        is_active=True,
        school__is_active=True,
        school__enable_erp_sync=True,
    ).exclude(api_base_url='')

    queued = 0
    for conn in connections:
        poll_erp_connection_task.delay(str(conn.id))
        queued += 1
    return {'queued_connections': queued}
