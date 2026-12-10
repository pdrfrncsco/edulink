import ipaddress
import logging
import socket
from urllib.parse import urlparse

import requests
from django.conf import settings
from django.utils import timezone

from apps.erp_sync.models import ERPConnection, ERPSyncEvent
from apps.erp_sync.services.adapters import ERPAdapterError, parse_erp_payload
from apps.erp_sync.services.processor import process_erp_event

logger = logging.getLogger(__name__)


def validate_outbound_erp_url(raw_url: str) -> str:
    """
    Valida URL de polling ERP contra SSRF:
    - Exige HTTPS em produção (HTTP permitido apenas se DEBUG=True e não para destinos internos bloqueados).
    - Resolve DNS e bloqueia IPs privados, loopback, link-local, multicast, reservados e metadados cloud.
    """
    cleaned = (raw_url or '').strip().rstrip('/')
    if not cleaned:
        raise ValueError('Conector sem URL Base da API configurada para polling.')

    parsed = urlparse(cleaned)
    allowed_schemes = ('https', 'http') if settings.DEBUG else ('https',)
    if parsed.scheme not in allowed_schemes:
        raise ValueError(
            'O URL Base da API ERP deve utilizar HTTPS.'
            if not settings.DEBUG
            else 'Esquema de URL inválido para API ERP.'
        )

    hostname = (parsed.hostname or '').strip().lower()
    if not hostname:
        raise ValueError('O URL Base da API ERP não contém um hostname válido.')

    forbidden_hosts = {'localhost', 'backend', 'keycloak', 'db', 'redis', 'caddy', 'frontend', 'minio', 'metadata.google.internal'}
    if hostname in forbidden_hosts or hostname.endswith(('.internal', '.local', '.localhost')):
        raise ValueError('Destino de rede interna não permitido para polling ERP.')

    port = parsed.port or (443 if parsed.scheme == 'https' else 80)
    try:
        addr_infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise ValueError(f'Não foi possível resolver o domínio do ERP ({hostname}).') from exc

    if not addr_infos:
        raise ValueError(f'Sem registos DNS válidos para o domínio do ERP ({hostname}).')

    for info in addr_infos:
        sockaddr = info[4]
        ip_str = sockaddr[0]
        try:
            ip_obj = ipaddress.ip_address(ip_str)
        except ValueError as exc:
            raise ValueError('Endereço IP resolvido inválido para o ERP.') from exc

        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
            or ip_obj.is_unspecified
            or not ip_obj.is_global
        ):
            raise ValueError('Endereço IP privado ou interno bloqueado por política anti-SSRF.')

    return cleaned


def poll_erp_connection(conn: ERPConnection) -> dict:
    """
    Executa sincronização Pull (HTTP GET) no ERP escolar configurado com `api_base_url`
    e API Key encriptada, respeitando proteção anti-SSRF e idempotência por `event_id`.
    """
    if not conn.is_active:
        return {'status': 'inactive', 'processed': 0, 'ignored_duplicates': 0, 'failed': 0}

    base_url = validate_outbound_erp_url(conn.api_base_url)

    headers = {'Accept': 'application/json'}
    api_key = conn.get_api_key()
    if api_key:
        headers['Authorization'] = f'Bearer {api_key}'
        headers['X-Api-Key'] = api_key

    params = {}
    if conn.last_event_at:
        params['since'] = conn.last_event_at.isoformat()

    try:
        resp = requests.get(
            base_url,
            headers=headers,
            params=params,
            timeout=15,
            allow_redirects=False,
        )
    except requests.RequestException as exc:
        conn.last_sync_status = ERPConnection.SyncStatus.ERROR
        conn.last_error = 'Falha de ligação ao servidor ERP externo.'
        conn.save(update_fields=['last_sync_status', 'last_error', 'updated_at'])
        logger.warning("Falha de rede no polling ERP (%s): %s", conn.id, exc)
        raise ConnectionError(conn.last_error) from exc

    if 300 <= resp.status_code < 400:
        conn.last_sync_status = ERPConnection.SyncStatus.ERROR
        conn.last_error = f'Redirecionamento HTTP ({resp.status_code}) não permitido no conector ERP.'
        conn.save(update_fields=['last_sync_status', 'last_error', 'updated_at'])
        raise ConnectionError(conn.last_error)

    if resp.status_code >= 400:
        conn.last_sync_status = ERPConnection.SyncStatus.ERROR
        conn.last_error = f'O servidor ERP respondeu com erro HTTP {resp.status_code}.'
        conn.save(update_fields=['last_sync_status', 'last_error', 'updated_at'])
        raise ConnectionError(conn.last_error)

    try:
        body = resp.json()
    except ValueError as exc:
        conn.last_sync_status = ERPConnection.SyncStatus.ERROR
        conn.last_error = 'O servidor ERP devolveu uma resposta não-JSON.'
        conn.save(update_fields=['last_sync_status', 'last_error', 'updated_at'])
        raise ConnectionError(conn.last_error) from exc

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
        ).exclude(
            processing_status=ERPSyncEvent.ProcessingStatus.FAILED,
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
