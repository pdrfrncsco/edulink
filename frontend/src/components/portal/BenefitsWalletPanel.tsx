'use client';

import React, { useState } from 'react';
import { RefreshCw, Receipt, Ticket } from 'lucide-react';
import { Button, CopyButton, EmptyState, ServiceBrandMark, StatusBadge } from '@/components/ui';
import { formatAOA, formatDateAO, formatDateTimeAO } from '@/lib/formatters';
import type { RedemptionItem, StudentPaymentItem } from './types';

interface BenefitsWalletPanelProps {
  vouchers: RedemptionItem[];
  payments: StudentPaymentItem[];
  loading: boolean;
  isOffline?: boolean;
  embedded?: boolean;
  onRefresh: () => void;
}

const PAYMENT_STATUS_TONES: Record<string, 'warning' | 'success' | 'error' | 'neutral'> = {
  PENDING: 'warning',
  CONFIRMED: 'success',
  FAILED: 'error',
  EXPIRED: 'neutral',
};

/**
 * Displays the student/teacher's digital voucher wallet (`EDULINK-XXXX`)
 * with store redemption state and Multicaixa Express / KWiK payment references.
 */
export default function BenefitsWalletPanel({
  vouchers,
  payments,
  loading,
  isOffline = false,
  embedded = false,
  onRefresh,
}: BenefitsWalletPanelProps) {
  const [showAllVouchers, setShowAllVouchers] = useState(false);
  const [showAllPayments, setShowAllPayments] = useState(false);

  const visibleVouchers = showAllVouchers ? vouchers : vouchers.slice(0, 5);
  const visiblePayments = showAllPayments ? payments : payments.slice(0, 5);
  const pendingCount = payments.filter((p) => p.status === 'PENDING').length;

  return (
    <div className={embedded ? 'space-y-4' : 'border-t border-stone-200 pt-4 space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Ticket className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-stone-700">
            Carteira de Vouchers &amp; Pagamentos
          </h3>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          loading={loading}
          disabled={isOffline}
          onClick={onRefresh}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Atualizar
        </Button>
      </div>

      {/* Vouchers emitidos */}
      <section aria-labelledby="wallet-vouchers-heading" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h4 id="wallet-vouchers-heading" className="text-[11px] font-bold uppercase tracking-wider text-stone-600">
            Os Meus Vouchers ({vouchers.length})
          </h4>
          {vouchers.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllVouchers((prev) => !prev)}
              className="text-[11px] font-semibold text-teal-700 hover:underline min-h-11 px-2"
            >
              {showAllVouchers ? 'Ver menos' : `Ver todos (${vouchers.length})`}
            </button>
          )}
        </div>

        {vouchers.length === 0 ? (
          <EmptyState
            compact
            title={isOffline ? 'Carteira indisponível offline' : 'Sem vouchers emitidos'}
            description={
              isOffline
                ? 'Ligue-se à internet para sincronizar os seus códigos de parceiros e pagamentos.'
                : 'Resgate uma vantagem gratuita ou conclua um pacote para receber o seu código EDULINK.'
            }
          />
        ) : (
          <ul className="space-y-2">
            {visibleVouchers.map((v) => {
              const isUsed = Boolean(v.redeemed_in_store_at) || v.status === 'USED';
              const isCancelled = v.status === 'CANCELLED';
              return (
                <li
                  key={v.id}
                  className="rounded-xl bg-stone-50 border border-stone-200/90 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ServiceBrandMark
                        name={v.partner_name}
                        logoUrl={v.partner_logo_url}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-stone-900 truncate">{v.partner_name}</p>
                        <p className="text-[11px] text-stone-600 truncate">{v.offer_title}</p>
                      </div>
                    </div>
                    {isCancelled ? (
                      <StatusBadge tone="error">Cancelado</StatusBadge>
                    ) : isUsed ? (
                      <StatusBadge tone="neutral">Utilizado em loja</StatusBadge>
                    ) : (
                      <StatusBadge tone="success" dot>
                        Pronto a usar
                      </StatusBadge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-200/70">
                    <span className="text-[11px] text-stone-500">
                      {isUsed && v.redeemed_in_store_at
                        ? `Validado em loja: ${formatDateTimeAO(v.redeemed_in_store_at)}`
                        : `Emitido em ${formatDateAO(v.redeemed_at)}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <code className="text-xs font-mono font-bold text-teal-800">{v.voucher_code}</code>
                      <CopyButton value={v.voucher_code} label="Copiar" copiedLabel="Copiado" size="sm" />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Referências e pagamentos em Kwanzas */}
      {(payments.length > 0 || pendingCount > 0) && (
        <section aria-labelledby="wallet-payments-heading" className="space-y-2 pt-2 border-t border-stone-100">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Receipt className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
              <h4 id="wallet-payments-heading" className="text-[11px] font-bold uppercase tracking-wider text-stone-600">
                Pagamentos MCX/KWiK ({payments.length})
              </h4>
            </div>
            {payments.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllPayments((prev) => !prev)}
                className="text-[11px] font-semibold text-teal-700 hover:underline min-h-11 px-2"
              >
                {showAllPayments ? 'Ver menos' : `Ver todos (${payments.length})`}
              </button>
            )}
          </div>

          <ul className="space-y-2">
            {visiblePayments.map((pay) => {
              const tone = PAYMENT_STATUS_TONES[pay.status] || 'neutral';
              return (
                <li
                  key={pay.id}
                  className="rounded-xl border border-stone-200 bg-white p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900 truncate">
                        {pay.description}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {pay.method_label} · <span className="tabular-nums font-semibold text-stone-800">{formatAOA(pay.amount_aoa)}</span>
                      </p>
                    </div>
                    <StatusBadge tone={tone}>
                      {pay.status === 'PENDING'
                        ? 'Aguardando Pagamento'
                        : pay.status === 'CONFIRMED'
                        ? 'Pago'
                        : pay.status_label}
                    </StatusBadge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100">
                    <span className="text-[11px] tabular-nums text-stone-500">
                      {pay.invoice_number ? (
                        <>
                          Fatura AGT:{' '}
                          <span className="font-mono font-semibold text-stone-800">
                            {pay.invoice_number}
                          </span>
                        </>
                      ) : (
                        formatDateTimeAO(pay.created_at)
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-stone-500">Ref.</span>
                      <code className="text-xs font-mono font-semibold text-stone-800">{pay.reference}</code>
                      <CopyButton value={pay.reference} label="Copiar Ref." copiedLabel="Copiada" size="sm" />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
