import logging
import requests
from django.utils import timezone

from apps.erp_sync.models import ERPConnection, ERPSyncEvent
from apps.erp_sync.services.adapters import ERPAdapterError, parse_erp_payload
from apps.erp_sync.services.processor import process_erp_event

logger = logging.getLogger(__name__)


def poll_erp_connection(conn: ERPConnection) -> dict:
    """
    Executa sincronização Pull (HTTP GET) no ERP escolar configurado com `api_base_url`
    e API Key encriptada, respeitando idempotência por `event_id`.
    """
    if not conn.is_active:
        return {'status': 'inactive', 'processed': 0, 'ignored_duplicates': 0, 'failed': 0}

    base_url = (conn.api_base_url or '').strip().rstrip('/')
    if not base_url:
        raise ValueError('Conector sem URL Base da API configurada para polling.')

    headers = {'Accept': 'application/json'}
    api_key = conn.get_api_key()
    if api_key:
        headers['Authorization'] = f'Bearer {api_key}'
        headers['X-Api-Key'] = api_key

    params = {}
    if conn.last_event_at:
        params['since'] = conn.last_event_at.isoformat()

    try:
        resp = requests.get(base_url, headers=headers, params=params, timeout=15)
    except requests.RequestException as exc:
        conn.last_sync_status = ERPConnection.SyncStatus.ERROR
        conn.last_error = f"Falha de rede no polling ERP: {exc}"[:500]
        conn.save(update_fields=['last_sync_status', 'last_error', 'updated_at'])
        raise ConnectionError(conn.last_error) from exc

    if resp.status_code >= 400:
        conn.last_sync_status = ERPConnection.SyncStatus.ERROR
        conn.last_error = f"ERP devolveu HTTP {resp.status_code}: {resp.text[:300]}"
        conn.save(update_fields=['last_sync_status', 'last_error', 'updated_at'])
        raise ConnectionError(conn.last_error)

    body = resp.json()
    if isinstance(body, list):
        items = body
    elif isinstance(body, dict):
        items = body.get('events') or body.get('results') or body.get('data') or []
    else:
        items = []

    processed = 0
    ignored_duplicates = 0
    failed = 0

    for item in items:
        if not isinstance(item, dict):
            failed += 1
            continue
        try:
            canonical = parse_erp_payload(conn.provider, item)
        except ERPAdapterError as exc:
            logger.warning("Evento ERP inválido no polling (%s): %s", conn.id, exc)
            failed += 1
            continue

        if canonical.event_id and ERPSyncEvent.objects.filter(
            connection=conn,
            event_id=canonical.event_id,
            processing_status=ERPSyncEvent.ProcessingStatus.PROCESSED,
        ).exists():
            ignored_duplicates += 1
            continue

        event = ERPSyncEvent.objects.create(
            connection=conn,
            school=conn.school,
            provider=conn.provider,
            event_id=canonical.event_id,
            event_type=canonical.event_type,
            payload=item,
        )
        result_event = process_erp_event(event)
        if result_event.processing_status == ERPSyncEvent.ProcessingStatus.PROCESSED:
            processed += 1
        elif result_event.processing_status == ERPSyncEvent.ProcessingStatus.IGNORED:
            ignored_duplicates += 1
        else:
            failed += 1

    conn.last_event_at = timezone.now()
    conn.last_sync_status = (
        ERPConnection.SyncStatus.SUCCESS if failed == 0 else ERPConnection.SyncStatus.ERROR
    )
    if failed == 0:
        conn.last_error = ''
    conn.save(update_fields=['last_event_at', 'last_sync_status', 'last_error', 'updated_at'])

    return {
        'status': conn.last_sync_status,
        'fetched': len(items),
        'processed': processed,
        'ignored_duplicates': ignored_duplicates,
        'failed': failed,
    }
