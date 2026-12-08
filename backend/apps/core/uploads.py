import mimetypes
import xml.etree.ElementTree as ET
from pathlib import Path

from django.http import FileResponse

ALLOWED_RASTER_EXTENSIONS = {'png', 'jpg', 'jpeg', 'webp'}
ALLOWED_LOGO_EXTENSIONS = ALLOWED_RASTER_EXTENSIONS | {'svg'}
ALLOWED_DOCUMENT_EXTENSIONS = {'pdf', 'png', 'jpg', 'jpeg'}

_FORBIDDEN_SVG_TAGS = {
    'script',
    'foreignobject',
    'iframe',
    'object',
    'embed',
    'audio',
    'video',
    'link',
}


def _is_valid_raster_header(head: bytes, ext: str) -> bool:
    if ext == 'png':
        return head.startswith(b'\x89PNG\r\n\x1a\n')
    if ext in {'jpg', 'jpeg'}:
        return head.startswith(b'\xff\xd8\xff')
    if ext == 'webp':
        return head[:4] == b'RIFF' and head[8:12] == b'WEBP'
    return False


def _is_safe_svg_bytes(raw_bytes: bytes) -> tuple[bool, str]:
    lowered_head = raw_bytes[:1024].lower()
    if b'<!doctype' in lowered_head or b'<!entity' in lowered_head:
        return False, 'SVG inválido: declarações DOCTYPE ou ENTITY não são permitidas.'

    try:
        decoded = raw_bytes.decode('utf-8')
        root = ET.fromstring(decoded)
    except (UnicodeDecodeError, ET.ParseError):
        return False, 'Ficheiro SVG malformado ou codificação inválida.'

    root_tag = root.tag.split('}')[-1].lower()
    if root_tag != 'svg':
        return False, 'O ficheiro SVG deve ter um elemento raiz <svg>.'

    for element in root.iter():
        local_tag = element.tag.split('}')[-1].lower() if isinstance(element.tag, str) else ''
        if local_tag in _FORBIDDEN_SVG_TAGS:
            return False, 'O ficheiro SVG contém elementos ativos não permitidos.'

        for attr_name, attr_val in element.attrib.items():
            attr_local = attr_name.split('}')[-1].lower()
            val_lower = (attr_val or '').strip().lower()
            if attr_local.startswith('on'):
                return False, 'O ficheiro SVG contém atributos de eventos não permitidos.'
            if any(proto in val_lower for proto in ('javascript:', 'vbscript:', 'data:text/html')):
                return False, 'O ficheiro SVG contém referências de script não permitidas.'
            if attr_local in {'href', 'xlink:href'} and val_lower.startswith(('http://', 'https://', '//')):
                return False, 'O ficheiro SVG não pode referenciar recursos externos.'

    return True, ''


def validate_logo_upload(
    uploaded_file,
    *,
    allow_svg: bool = False,
    max_bytes: int = 2 * 1024 * 1024,
) -> tuple[bool, str]:
    """
    Valida tamanho, extensão e conteúdo real (magic bytes ou XML SVG seguro)
    para uploads diretos de logótipos escolares, serviços digitais e parceiros.
    """
    if not uploaded_file:
        return False, 'Envie o ficheiro de imagem no campo logo.'
    if uploaded_file.size > max_bytes:
        return False, f'O logótipo excede o limite de {max_bytes // (1024 * 1024)} MB.'

    allowed = ALLOWED_LOGO_EXTENSIONS if allow_svg else ALLOWED_RASTER_EXTENSIONS
    ext = Path(uploaded_file.name or '').suffix.lower().lstrip('.')
    if ext not in allowed:
        formats_label = 'PNG, SVG, JPG ou WebP' if allow_svg else 'PNG, JPG ou WebP'
        return False, f'Formato inválido. Utilize uma imagem {formats_label} válida.'

    pos = uploaded_file.tell() if hasattr(uploaded_file, 'tell') else 0
    if ext == 'svg':
        raw_bytes = uploaded_file.read()
        if hasattr(uploaded_file, 'seek'):
            uploaded_file.seek(pos)
        return _is_safe_svg_bytes(raw_bytes)

    head = uploaded_file.read(16)
    if hasattr(uploaded_file, 'seek'):
        uploaded_file.seek(pos)
    if not _is_valid_raster_header(head, ext):
        return False, 'Formato inválido. O conteúdo do ficheiro não corresponde a uma imagem válida.'
    return True, ''


def validate_document_upload(
    uploaded_file,
    *,
    max_bytes: int = 10 * 1024 * 1024,
) -> tuple[bool, str]:
    """
    Valida tamanho, extensão e assinatura binária (magic bytes) para comprovativos
    legais de onboarding (PDF, PNG, JPG/JPEG) e talões IBAN.
    """
    if not uploaded_file:
        return False, 'Envie um ficheiro digitalizado (PDF, PNG ou JPG).'
    if uploaded_file.size > max_bytes:
        return False, f'O ficheiro excede o limite máximo de {max_bytes // (1024 * 1024)} MB.'

    ext = Path(uploaded_file.name or '').suffix.lower().lstrip('.')
    if ext not in ALLOWED_DOCUMENT_EXTENSIONS:
        return False, 'Formato inválido. Utilize PDF, PNG ou JPG.'

    pos = uploaded_file.tell() if hasattr(uploaded_file, 'tell') else 0
    head = uploaded_file.read(32)
    if hasattr(uploaded_file, 'seek'):
        uploaded_file.seek(pos)

    if ext == 'pdf':
        if not head.lstrip().startswith(b'%PDF-'):
            return False, 'Ficheiro PDF inválido ou corrompido (assinatura %PDF- ausente).'
        return True, ''

    if not _is_valid_raster_header(head, ext):
        return False, 'Conteúdo inválido. A imagem não corresponde a um ficheiro PNG ou JPG válido.'
    return True, ''


def build_public_logo_response(file_field) -> FileResponse:
    """Constrói resposta HTTP pública com cabeçalhos defensivos para entrega de logótipos."""
    filename = Path(file_field.name).name
    ext = Path(filename).suffix.lower()
    content_type, _ = mimetypes.guess_type(filename)
    if ext == '.svg':
        content_type = 'image/svg+xml'

    response = FileResponse(
        file_field.open('rb'),
        as_attachment=False,
        filename=filename,
        content_type=content_type or 'image/png',
    )
    response['X-Content-Type-Options'] = 'nosniff'
    response['Cache-Control'] = 'public, max-age=86400'
    if ext == '.svg':
        response['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'"
    return response
