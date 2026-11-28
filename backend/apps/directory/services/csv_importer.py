import csv
import io
import re
import unicodedata
from django.db import transaction
from apps.directory.models import AcademicUser, Enrollment
from apps.tenants.models import School


def remove_accents(text: str) -> str:
    """Remove acentos e caracteres diacríticos mantendo apenas letras ascii e hífens."""
    nfkd_form = unicodedata.normalize('NFKD', text)
    return "".join([c for c in nfkd_form if not unicodedata.combining(c)])


def generate_institutional_email(full_name: str, school_domain: str, school: School, exclude_user_id=None) -> str:
    """
    Gera um endereço de e-mail institucional padronizado no formato:
    primeiro.ultimo@escola.edu.ao
    Lida com partículas (de, da, do, dos, das, e) e colisões numéricas.
    """
    cleaned = remove_accents(full_name.strip().lower())
    # Remove pontuações e caracteres especiais
    cleaned = re.sub(r'[^a-z\s-]', '', cleaned)
    tokens = [t for t in cleaned.split() if t]

    if not tokens:
        tokens = ['utilizador', 'academico']

    ignored_particles = {'de', 'da', 'do', 'dos', 'das', 'e'}
    significant_tokens = [t for t in tokens if t not in ignored_particles]

    if not significant_tokens:
        significant_tokens = tokens

    first_name = significant_tokens[0]
    last_name = significant_tokens[-1] if len(significant_tokens) > 1 else 'edu'

    base_local_part = f"{first_name}.{last_name}"
    candidate_email = f"{base_local_part}@{school_domain}"

    # Verificação de colisão global (institutional_email tem unique=True)
    qs = AcademicUser.objects.filter(institutional_email=candidate_email)
    if exclude_user_id:
        qs = qs.exclude(id=exclude_user_id)

    if not qs.exists():
        return candidate_email

    counter = 2
    while True:
        candidate_email = f"{base_local_part}{counter}@{school_domain}"
        qs = AcademicUser.objects.filter(institutional_email=candidate_email)
        if exclude_user_id:
            qs = qs.exclude(id=exclude_user_id)
        if not qs.exists():
            return candidate_email
        counter += 1


def migrate_school_email_domain(school: School) -> dict:
    """
    Atualiza endereços de demonstração (@{preview_slug}.edulink.ao) para o domínio
    definitivo (.edu.ao) da escola após aprovação institucional, mantendo unicidade.
    """
    if not school.domain:
        raise ValueError('A escola ainda não possui domínio definitivo (.edu.ao) configurado.')

    target_domain = school.domain.strip().lower()
    migrated = 0
    skipped = 0

    with transaction.atomic():
        users = AcademicUser.objects.select_for_update().filter(school=school)
        for academic_user in users:
            current_email = (academic_user.institutional_email or '').strip().lower()
            if current_email.endswith(f'@{target_domain}'):
                continue

            new_email = generate_institutional_email(
                academic_user.full_name,
                target_domain,
                school,
                exclude_user_id=academic_user.id,
            )
            academic_user.institutional_email = new_email
            academic_user.save(update_fields=['institutional_email', 'updated_at'])

            profile = getattr(academic_user, 'account_profile', None)
            if profile and profile.user_id:
                django_user = profile.user
                from django.contrib.auth import get_user_model
                UserModel = get_user_model()
                if not UserModel.objects.exclude(id=django_user.id).filter(username__iexact=new_email).exists():
                    django_user.username = new_email
                    django_user.email = new_email
                    django_user.save(update_fields=['username', 'email'])
                else:
                    skipped += 1
            migrated += 1

    return {'domain': target_domain, 'migrated_count': migrated, 'login_conflicts_skipped': skipped}


class CSVImporterService:
    """
    Serviço de importação em lote de estudantes e professores
    a partir de ficheiros CSV ou Excel (.xlsx) da secretaria escolar (Kacennu, KLASSE, SysPortal, Excel).
    """

    @staticmethod
    def _cell_to_str(value) -> str:
        if value is None:
            return ''
        if isinstance(value, bool):
            return 'TRUE' if value else 'FALSE'
        if isinstance(value, float) and value.is_integer():
            return str(int(value))
        return str(value).strip()

    @classmethod
    def _extract_spreadsheet_rows(cls, file_content_or_stream) -> tuple[list[str], list[tuple[int, dict[str, str]]]]:
        """Lê linhas normalizadas a partir de CSV (bytes/str/file) ou folha Excel (.xlsx)."""
        file_name = (getattr(file_content_or_stream, 'name', '') or '').lower()

        if isinstance(file_content_or_stream, str):
            raw_bytes = file_content_or_stream.encode('utf-8')
        elif isinstance(file_content_or_stream, bytes):
            raw_bytes = file_content_or_stream
        else:
            raw_bytes = file_content_or_stream.read()
            if hasattr(file_content_or_stream, 'seek'):
                try:
                    file_content_or_stream.seek(0)
                except Exception:
                    pass
            if isinstance(raw_bytes, str):
                raw_bytes = raw_bytes.encode('utf-8')

        is_xlsx = file_name.endswith('.xlsx') or raw_bytes[:4] == b'PK\x03\x04'
        if is_xlsx:
            import openpyxl

            wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), read_only=True, data_only=True)
            try:
                ws = wb.active
                rows_iter = ws.iter_rows(values_only=True)
                try:
                    header_tuple = next(rows_iter)
                except StopIteration:
                    return [], []
                raw_headers = [cls._cell_to_str(cell) for cell in header_tuple]
                headers = [remove_accents(h.lower().replace(' ', '_')) for h in raw_headers]
                extracted: list[tuple[int, dict[str, str]]] = []
                for row_idx, values in enumerate(rows_iter, start=2):
                    str_values = [cls._cell_to_str(v) for v in values]
                    if not any(str_values):
                        continue
                    row_dict = {
                        headers[idx]: str_values[idx] if idx < len(str_values) else ''
                        for idx in range(len(headers))
                        if headers[idx]
                    }
                    extracted.append((row_idx, row_dict))
                return [h for h in raw_headers if h], extracted
            finally:
                wb.close()

        # CSV (UTF-8 BOM fallback para Latin-1)
        try:
            decoded = raw_bytes.decode('utf-8-sig')
        except UnicodeDecodeError:
            decoded = raw_bytes.decode('latin-1')

        sample = decoded[:2048]
        delimiter = ';' if sample.count(';') > sample.count(',') else ','
        reader = csv.DictReader(io.StringIO(decoded), delimiter=delimiter)
        raw_headers = list(reader.fieldnames or [])
        extracted_csv: list[tuple[int, dict[str, str]]] = []
        for row_idx, raw_row in enumerate(reader, start=2):
            row = {
                remove_accents(k.strip().lower().replace(' ', '_')): (v or '').strip()
                for k, v in raw_row.items()
                if k
            }
            if any(row.values()):
                extracted_csv.append((row_idx, row))
        return raw_headers, extracted_csv

    @staticmethod
    def _parse_normalized_row(row_idx: int, row: dict[str, str], school: School, default_academic_year: str) -> dict:
        full_name = (
            row.get('nome_completo')
            or row.get('nome')
            or row.get('estudante')
            or row.get('aluno')
            or row.get('professor')
            or ''
        )
        bi_or_id = (
            row.get('bi_ou_processo')
            or row.get('bi')
            or row.get('processo')
            or row.get('numero_processo')
            or row.get('nif')
            or ''
        )
        role_raw = (
            row.get('papel')
            or row.get('tipo')
            or row.get('funcao')
            or row.get('role')
            or 'STUDENT'
        ).upper()
        grade_class = (
            row.get('classe_turma')
            or row.get('turma')
            or row.get('classe')
            or row.get('curso')
            or 'Geral'
        )
        academic_year = row.get('ano_lectivo') or row.get('ano') or default_academic_year
        phone = row.get('telefone') or row.get('telemovel') or ''
        personal_email = row.get('email_pessoal') or row.get('email') or ''

        if any(x in role_raw for x in ['PROF', 'DOCENT', 'TEACH']):
            role = AcademicUser.Role.TEACHER
        elif any(x in role_raw for x in ['ADMIN', 'STAFF', 'SECRET', 'FUNC']):
            role = AcademicUser.Role.STAFF
        else:
            role = AcademicUser.Role.STUDENT

        return {
            'row_idx': row_idx,
            'full_name': full_name,
            'bi_or_id': bi_or_id or f"PROC-{school.id.hex[:4].upper()}-{row_idx}",
            'had_explicit_bi': bool(bi_or_id),
            'role_raw': role_raw,
            'role': role,
            'grade_class': grade_class,
            'academic_year': academic_year,
            'phone': phone,
            'personal_email': personal_email,
        }

    @classmethod
    def build_sample_xlsx_bytes(cls) -> bytes:
        """Gera uma folha Excel (.xlsx) modelo pronta para as secretarias preencherem em Angola."""
        import openpyxl
        from openpyxl.styles import Font

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = 'Directório Escolar'
        headers = [
            'nome_completo',
            'bi_ou_processo',
            'tipo',
            'classe_turma',
            'ano_lectivo',
            'telefone',
            'email_pessoal',
        ]
        ws.append(headers)
        for col_idx in range(1, len(headers) + 1):
            ws.cell(row=1, column=col_idx).font = Font(bold=True)

        sample_rows = [
            ['Ana Paula Manuel', '004411223LA045', 'Estudante', '10ª A', '2026/2027', '+244923111222', 'ana.encarregado@gmail.com'],
            ['Carlos Eduardo Neto', '007788991LA012', 'Professor', 'Matemática', '2026/2027', '+244912333444', 'carlos.neto@gmail.com'],
            ['Rosa Lukeni da Silva', '008811992LA033', 'Estudante', '9ª B', '2026/2027', '+244924555666', ''],
        ]
        for row in sample_rows:
            ws.append(row)

        out = io.BytesIO()
        wb.save(out)
        return out.getvalue()

    @classmethod
    def import_directory_csv(
        cls,
        school: School,
        file_content_or_stream,
        default_academic_year="2026/2027",
        dry_run: bool = False,
    ):
        headers, rows = cls._extract_spreadsheet_rows(file_content_or_stream)

        stats = {
            'headers': headers,
            'total_rows': 0,
            'created_users': 0,
            'updated_users': 0,
            'created_enrollments': 0,
            'errors': [],
            'role_counts': {'student': 0, 'teacher': 0, 'staff': 0},
            'preview_rows': [],
        }

        if dry_run:
            for row_idx, row in rows:
                stats['total_rows'] += 1
                parsed = cls._parse_normalized_row(row_idx, row, school, default_academic_year)
                if not parsed['full_name']:
                    stats['errors'].append(f"Linha {row_idx}: Nome não fornecido.")
                    continue
                if parsed['role'] == AcademicUser.Role.TEACHER:
                    stats['role_counts']['teacher'] += 1
                elif parsed['role'] == AcademicUser.Role.STAFF:
                    stats['role_counts']['staff'] += 1
                else:
                    stats['role_counts']['student'] += 1

                exists = AcademicUser.objects.filter(
                    school=school,
                    bi_or_student_id=parsed['bi_or_id'],
                ).exists()
                if exists:
                    stats['updated_users'] += 1
                else:
                    stats['created_users'] += 1
                    stats['created_enrollments'] += 1

                stats['preview_rows'].append(
                    {
                        'line_number': row_idx,
                        'full_name': parsed['full_name'],
                        'bi_or_id': parsed['bi_or_id'] if parsed['had_explicit_bi'] else '',
                        'role': parsed['role'],
                        'role_raw': parsed['role_raw'],
                        'grade_class': parsed['grade_class'],
                        'academic_year': parsed['academic_year'],
                        'phone': parsed['phone'],
                        'personal_email': parsed['personal_email'],
                    }
                )
            return stats

        with transaction.atomic():
            for row_idx, row in rows:
                stats['total_rows'] += 1
                parsed = cls._parse_normalized_row(row_idx, row, school, default_academic_year)
                full_name = parsed['full_name']
                if not full_name:
                    stats['errors'].append(f"Linha {row_idx}: Nome não fornecido.")
                    continue

                bi_or_id = parsed['bi_or_id']
                role = parsed['role']
                grade_class = parsed['grade_class']
                academic_year = parsed['academic_year']
                phone = parsed['phone']
                personal_email = parsed['personal_email']

                user = AcademicUser.objects.filter(school=school, bi_or_student_id=bi_or_id).first()

                if user:
                    user.full_name = full_name
                    user.role = role
                    if phone:
                        user.phone = phone
                    if personal_email and '@' in personal_email:
                        user.personal_email = personal_email
                    user.save()
                    stats['updated_users'] += 1
                else:
                    email_domain = school.domain or school.effective_site_host
                    inst_email = generate_institutional_email(full_name, email_domain, school)
                    user = AcademicUser.objects.create(
                        school=school,
                        full_name=full_name,
                        role=role,
                        bi_or_student_id=bi_or_id,
                        institutional_email=inst_email,
                        phone=phone,
                        personal_email=personal_email if (personal_email and '@' in personal_email) else None,
                        is_active=True,
                    )
                    stats['created_users'] += 1

                enrollment, created_enr = Enrollment.objects.get_or_create(
                    user=user,
                    school=school,
                    academic_year=academic_year,
                    defaults={
                        'grade_class': grade_class,
                        'status': Enrollment.Status.ACTIVE,
                    },
                )
                if created_enr:
                    stats['created_enrollments'] += 1
                elif enrollment.grade_class != grade_class:
                    enrollment.grade_class = grade_class
                    enrollment.save()

        return stats
