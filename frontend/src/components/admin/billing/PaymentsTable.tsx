'use client';

import React, { useRef } from 'react';
import {
  Button,
  CopyButton,
  DataTable,
  StatusBadge,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/ui';
import { formatAOA } from '@/lib/formatters';
import type { ExtendedPayment } from './types';

interface PaymentsTableProps {
  payments: ExtendedPayment[];
  pagination?: DataTablePagination;
  isPlatformAdmin: boolean;
  busy: boolean;
  fetching?: boolean;
  onRequestSandboxConfirm: (payment: ExtendedPayment) => void;
  onRequestIbanConfirm: (payment: ExtendedPayment) => void;
  onUploadIbanProof: (payment: ExtendedPayment, file: File) => void;
  onOpenIbanProof: (payment: ExtendedPayment) => void;
}

/** Ledger of Kwanza payment references, IBAN transfer proofs, and AGT settlement state. */
export default function PaymentsTable({
  payments,
  pagination,
  isPlatformAdmin,
  busy,
  fetching = false,
  onRequestSandboxConfirm,
  onRequestIbanConfirm,
  onUploadIbanProof,
  onOpenIbanProof,
}: PaymentsTableProps) {
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  if (payments.length === 0) return null;

  const columns: DataTableColumn<ExtendedPayment>[] = [
    {
      key: 'reference',
      header: 'Referência',
      isRowHeader: true,
      cellClassName: 'font-mono text-xs',
      render: (pay) => (
        <div className="inline-flex items-center gap-1.5">
          <span>{pay.reference}</span>
          <CopyButton value={pay.reference} label="Copiar" copiedLabel="Copiada" size="sm" />
        </div>
      ),
    },
    {
      key: 'method',
      header: 'Canal',
      render: (pay) => pay.method_label,
    },
    {
      key: 'amount',
      header: 'Montante',
      cellClassName: 'tabular-nums font-semibold text-stone-900',
      render: (pay) => formatAOA(pay.amount_aoa),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (pay) => (
        <StatusBadge tone={pay.status === 'CONFIRMED' ? 'success' : 'warning'} dot>
          {pay.status_label || pay.status}
        </StatusBadge>
      ),
    },
    {
      key: 'settlement',
      header: 'Liquidação / Fatura',
      render: (pay) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {pay.has_transfer_proof && pay.transfer_proof_path && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenIbanProof(pay)}
            >
              Ver Comprovativo
            </Button>
          )}

          {pay.status === 'PENDING' ? (
            pay.payment_method === 'BANK_TRANSFER' ? (
              <>
                <input
                  ref={(el) => {
                    fileInputRefs.current[pay.id] = el;
                  }}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadIbanProof(pay, file);
                    e.target.value = '';
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => fileInputRefs.current[pay.id]?.click()}
                >
                  {pay.has_transfer_proof ? 'Substituir Comprovativo' : 'Anexar Comprovativo IBAN'}
                </Button>
                {isPlatformAdmin && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() => onRequestIbanConfirm(pay)}
                  >
                    Confirmar IBAN
                  </Button>
                )}
              </>
            ) : isPlatformAdmin && pay.sandbox_confirm_allowed ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => onRequestSandboxConfirm(pay)}
              >
                Confirmar (Sandbox)
              </Button>
            ) : (
              <span className="text-xs text-amber-800 font-medium">
                Aguardar liquidação {pay.method_label}
              </span>
            )
          ) : pay.invoice_number ? (
            <span className="text-xs font-mono text-stone-700">{pay.invoice_number}</span>
          ) : (
            <span className="text-xs font-medium text-emerald-700">Liquidado</span>
          )}
        </div>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={payments}
      getRowKey={(pay) => pay.id}
      caption="Pagamentos em Kwanzas"
      pagination={pagination}
      loading={fetching}
    />
  );
}
