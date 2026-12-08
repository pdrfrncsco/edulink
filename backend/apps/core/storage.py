from pathlib import Path

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.core.files.storage import FileSystemStorage


def build_private_document_storage():
    """
    Factory de armazenamento privado para documentos legais (Alvará, NIF, BI)
    e comprovativos IBAN. Suporta FileSystemStorage local (fora de MEDIA_ROOT) ou
    Object Storage S3-compatible privado (Cloudflare R2 / MinIO).
    """
    backend = (getattr(settings, 'PRIVATE_STORAGE_BACKEND', 'filesystem') or 'filesystem').strip().lower()
    if backend == 's3':
        bucket_name = (getattr(settings, 'PRIVATE_S3_BUCKET_NAME', '') or '').strip()
        access_key = (getattr(settings, 'PRIVATE_S3_ACCESS_KEY_ID', '') or '').strip()
        secret_key = (getattr(settings, 'PRIVATE_S3_SECRET_ACCESS_KEY', '') or '').strip()
        endpoint_url = (getattr(settings, 'PRIVATE_S3_ENDPOINT_URL', '') or '').strip()
        region_name = (getattr(settings, 'PRIVATE_S3_REGION_NAME', 'auto') or 'auto').strip()

        if not bucket_name or not access_key or not secret_key:
            raise ImproperlyConfigured(
                'PRIVATE_STORAGE_BACKEND=s3 requer PRIVATE_S3_BUCKET_NAME, '
                'PRIVATE_S3_ACCESS_KEY_ID e PRIVATE_S3_SECRET_ACCESS_KEY.'
            )

        try:
            from storages.backends.s3 import S3Storage
        except ImportError as exc:
            raise ImproperlyConfigured(
                'django-storages[s3] e boto3 são obrigatórios quando PRIVATE_STORAGE_BACKEND=s3.'
            ) from exc

        return S3Storage(
            bucket_name=bucket_name,
            access_key=access_key,
            secret_key=secret_key,
            endpoint_url=endpoint_url or None,
            region_name=region_name,
            default_acl='private',
            querystring_auth=True,
            file_overwrite=False,
            addressing_style='path',
            location='private',
        )

    root = getattr(settings, 'PRIVATE_STORAGE_ROOT', None) or (Path(settings.BASE_DIR) / 'private_storage')
    Path(root).mkdir(parents=True, exist_ok=True)
    return FileSystemStorage(location=str(root))
