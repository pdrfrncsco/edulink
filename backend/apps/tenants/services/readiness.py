from apps.tenants.models import OnboardingDocument, School

REQUIRED_ACCREDITATION_DOCS = [
    OnboardingDocument.DocumentType.ALVARA_MED_MESCTI,
    OnboardingDocument.DocumentType.NIF_CARD,
    OnboardingDocument.DocumentType.DIRECTOR_BI,
    OnboardingDocument.DocumentType.TECHNICAL_MANDATE,
]

DOC_LABELS = dict(OnboardingDocument.DocumentType.choices)


def compute_accreditation_readiness(school: School) -> dict:
    """
    Calcula o estado de prontidão pré-submissão para DNS.AO, Google Workspace,
    Microsoft 365 A1 e Canva para Educação em conformidade com as regras EduLink.
    """
    docs_by_type = {doc.doc_type: doc for doc in school.onboarding_documents.all()}

    missing_docs = [
        DOC_LABELS[doc_type]
        for doc_type in REQUIRED_ACCREDITATION_DOCS
        if doc_type not in docs_by_type
    ]
    rejected_docs = [
        DOC_LABELS[doc_type]
        for doc_type in REQUIRED_ACCREDITATION_DOCS
        if doc_type in docs_by_type
        and docs_by_type[doc_type].status == OnboardingDocument.ReviewStatus.REJECTED
    ]
    pending_review_docs = [
        DOC_LABELS[doc_type]
        for doc_type in REQUIRED_ACCREDITATION_DOCS
        if doc_type in docs_by_type
        and docs_by_type[doc_type].status == OnboardingDocument.ReviewStatus.PENDING
    ]

    docs_ready = len(missing_docs) == 0 and len(rejected_docs) == 0 and len(pending_review_docs) == 0
    has_official_domain = bool(school.domain and not school.domain.lower().endswith('.edulink.ao'))
    has_director_email = bool((school.director_external_email or '').strip())
    dns_ready = has_official_domain and school.dns_status == School.SetupStage.APPROVED

    domain_missing = []
    if not has_official_domain:
        domain_missing.append(
            'Atribuir domínio institucional oficial (.edu.ao) — subdomínios *.edulink.ao são apenas para demonstração.'
        )
    if missing_docs:
        domain_missing.append(f"Enviar documentos em falta: {', '.join(missing_docs)}.")
    if rejected_docs:
        domain_missing.append(f"Reenviar documentos rejeitados: {', '.join(rejected_docs)}.")
    if pending_review_docs:
        domain_missing.append(f"Aguardar validação /ops: {', '.join(pending_review_docs)}.")

    google_missing = []
    if not has_official_domain:
        google_missing.append('Domínio oficial próprio (.edu.ao) ativo fora de *.edulink.ao.')
    if has_official_domain and school.dns_status != School.SetupStage.APPROVED:
        google_missing.append('Concluir propagação DNS e site institucional ativo.')
    if not has_director_email:
        google_missing.append('Preencher e-mail externo da Direção (exigido no formulário Google).')
    if not docs_ready:
        google_missing.append('Todos os 4 comprovativos legais validados pela EduLink.')

    microsoft_missing = []
    if not has_official_domain:
        microsoft_missing.append('Domínio oficial próprio (.edu.ao) configurado no tenant.')
    if has_official_domain and school.dns_status != School.SetupStage.APPROVED:
        microsoft_missing.append('Registo TXT/MX Microsoft 365 validado no DNS.')
    if not docs_ready:
        microsoft_missing.append('Comprovativos legais (Alvará e NIF) validados.')

    if school.institution_type == School.InstitutionType.MESCTI_HIGHER_ED:
        canva_item = {
            'ready': False,
            'eligible_free': False,
            'summary': 'Ensino Superior (MESCTI): não elegível para Canva Educação gratuito (requer Canva for Campus).',
            'missing': ['Plano comercial Canva for Campus necessário para instituições MESCTI.'],
        }
    else:
        canva_missing = []
        if not has_official_domain:
            canva_missing.append('Domínio próprio (.edu.ao) e site escolar publicado.')
        if not docs_ready:
            canva_missing.append('Alvará MED K-12 validado pela equipa EduLink.')
        canva_item = {
            'ready': len(canva_missing) == 0,
            'eligible_free': True,
            'summary': (
                'Pronto para acreditação gratuita Canva Educação (MED K-12).'
                if not canva_missing
                else 'Faltam requisitos pré-submissão para Canva Educação.'
            ),
            'missing': canva_missing,
        }

    return {
        'is_demo_only': not has_official_domain,
        'site_privacy_url': f'https://{school.effective_site_host}/privacidade',
        'apd_compliant': bool(school.apd_notified),
        'providers': {
            'domain_and_docs': {
                'ready': has_official_domain and docs_ready and dns_ready,
                'summary': (
                    f'Domínio {school.domain} validado e 4/4 documentos aprovados.'
                    if has_official_domain and docs_ready and dns_ready
                    else 'Pré-requisitos de domínio oficial e dossiê documental em curso.'
                ),
                'missing': domain_missing,
            },
            'google_workspace': {
                'ready': len(google_missing) == 0,
                'summary': (
                    'Pronto para submissão Google Workspace for Education Fundamentals.'
                    if not google_missing
                    else 'Pendências antes de submeter à Google.'
                ),
                'missing': google_missing,
            },
            'microsoft_365': {
                'ready': len(microsoft_missing) == 0,
                'summary': (
                    'Pronto para validação académica Microsoft 365 A1.'
                    if not microsoft_missing
                    else 'Pendências antes de validar Microsoft 365 A1.'
                ),
                'missing': microsoft_missing,
            },
            'canva_education': canva_item,
        },
    }
