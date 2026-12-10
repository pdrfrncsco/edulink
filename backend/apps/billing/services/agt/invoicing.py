from datetime import datetime
from decimal import Decimal
import hashlib

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.billing.models import AGTInvoice, AGTSeriesSequence, KwanzaPayment
from .common import (
    IVA_RATE_AO,
    calculate_iva_breakdown,
    get_active_series,
    get_issuer_config,
)


def _build_agt_hash(
    issue_date: datetime,
    invoice_number: str,
    total_aoa: Decimal,
    previous_hash: str,
) -> tuple[str, str]:
    local_dt = timezone.localtime(issue_date)
    canonical = (
        f"{local_dt.strftime('%Y-%m-%dT%H:%M:%S')};"
        f"{invoice_number};"
        f"{total_aoa:.2f};"
        f"{previous_hash}"
    )
    digest = hashlib.sha256(canonical.encode('utf-8')).hexdigest()
    return digest, digest[:4].upper()


def _lock_series_sequence(series: str) -> AGTSeriesSequence:
    seq_row = AGTSeriesSequence.objects.filter(series=series).first()
    if seq_row is None:
        try:
            with transaction.atomic():
                AGTSeriesSequence.objects.create(series=series, last_sequence=0, last_hash='')
        except IntegrityError:
            pass
    return AGTSeriesSequence.objects.select_for_update().get(series=series)


@transaction.atomic
def issue_agt_invoice(payment: KwanzaPayment) -> AGTInvoice:
    """
    Emite uma Fatura Eletrónica compatível com AGT (Angola) com numeração sequencial
    atómica isolada por série anual, fuso Africa/Luanda, IVA 14%, hash encadeado SHA-256
    e estrutura SAF-T (AO). Idempotente por pagamento.
    """
    locked_payment = (
        KwanzaPayment.objects.select_for_update()
        .select_related('school', 'academic_user')
        .get(pk=payment.pk)
    )
    existing = AGTInvoice.objects.filter(payment=locked_payment).first()
    if existing:
        return existing

    issue_date = timezone.now()
    local_dt = timezone.localtime(issue_date)
    series = get_active_series(local_dt)
    issuer = get_issuer_config()

    seq_row = _lock_series_sequence(series)
    last_invoice = (
        AGTInvoice.objects.select_for_update()
        .filter(series=series)
        .order_by('-sequence_number')
        .first()
    )

    if last_invoice and last_invoice.sequence_number >= seq_row.last_sequence:
        next_seq = last_invoice.sequence_number + 1
        previous_hash = last_invoice.agt_hash
    else:
        next_seq = seq_row.last_sequence + 1
        previous_hash = seq_row.last_hash

    invoice_number = f'{series}/{next_seq:05d}'
    subtotal_aoa, iva_amount_aoa, total_aoa = calculate_iva_breakdown(locked_payment.amount_aoa)
    agt_hash, hash_control = _build_agt_hash(local_dt, invoice_number, total_aoa, previous_hash)

    customer_name = (
        locked_payment.customer_name
        or (locked_payment.school.name if locked_payment.school else '')
        or (locked_payment.academic_user.full_name if locked_payment.academic_user else '')
        or 'Consumidor Final'
    )
    customer_nif = (
        locked_payment.customer_nif
        or (locked_payment.school.nif if locked_payment.school else '')
        or '999999999'
    )
    description = locked_payment.description or 'Serviços de Plataforma Educacional EduLink'

    qr_payload = (
        f"A:{issuer['nif']}*B:{customer_nif}*C:AO*D:FT*E:N*"
        f"F:{local_dt.strftime('%Y%m%d')}*G:{invoice_number}*"
        f"H:{hash_control}*I1:AO*I7:{subtotal_aoa:.2f}*I8:{iva_amount_aoa:.2f}*"
        f"N:{iva_amount_aoa:.2f}*O:{total_aoa:.2f}*Q:{hash_control}*R:{issuer['software_cert']}"
    )

    saft_payload = {
        'InvoiceNo': invoice_number,
        'InvoiceStatus': 'N',
        'InvoiceDate': local_dt.strftime('%Y-%m-%d'),
        'SystemEntryDate': local_dt.strftime('%Y-%m-%dT%H:%M:%S'),
        'Hash': agt_hash,
        'HashControl': hash_control,
        'CustomerTaxID': customer_nif,
        'CustomerName': customer_name,
        'PaymentMethod': locked_payment.payment_method,
        'PaymentReference': locked_payment.reference,
        'Line': [
            {
                'LineNumber': 1,
                'Description': description,
                'Quantity': 1,
                'UnitOfMeasure': 'UN',
                'UnitPrice': f'{subtotal_aoa:.2f}',
                'TaxPercentage': f'{IVA_RATE_AO:.2f}',
                'TaxAmount': f'{iva_amount_aoa:.2f}',
            }
        ],
        'DocumentTotals': {
            'TaxPayable': f'{iva_amount_aoa:.2f}',
            'NetTotal': f'{subtotal_aoa:.2f}',
            'GrossTotal': f'{total_aoa:.2f}',
            'CurrencyCode': 'AOA',
        },
    }

    invoice = AGTInvoice.objects.create(
        school=locked_payment.school,
        payment=locked_payment,
        issuer_name=issuer['name'],
        issuer_nif=issuer['nif'],
        series=series,
        sequence_number=next_seq,
        invoice_number=invoice_number,
        issue_date=issue_date,
        customer_name=customer_name,
        customer_nif=customer_nif,
        subtotal_aoa=subtotal_aoa,
        iva_rate=IVA_RATE_AO,
        iva_amount_aoa=iva_amount_aoa,
        total_aoa=total_aoa,
        previous_hash=previous_hash,
        agt_hash=agt_hash,
        hash_control=hash_control,
        software_certificate_no=issuer['software_cert'],
        qr_payload=qr_payload,
        saft_payload=saft_payload,
    )

    seq_row.last_sequence = next_seq
    seq_row.last_hash = agt_hash
    seq_row.save(update_fields=['last_sequence', 'last_hash', 'updated_at'])
    return invoice
