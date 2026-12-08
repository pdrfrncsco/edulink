'use client';

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  Button,
  Card,
  ConfirmModal,
  Modal,
  TabPanel,
  Tabs,
  type DataTablePagination,
  type TabOption,
} from '@/components/ui';
import { authFetch, openProtectedDocument } from '@/lib/auth';
import { formatAOA } from '@/lib/formatters';
import { apiJson, type AGTInvoice, type CommercialPlan, type FeedbackState } from '../types';
import PaymentsTable from './PaymentsTable';
import SubscriptionForm from './SubscriptionForm';
import SubscriptionsTable from './SubscriptionsTable';
import {
  PAY_METHOD_SHORT,
  type ExtendedPayment,
  type ExtendedPlan,
  type ExtendedSubscription,
  type PayMethod,
} from './types';

interface SubscriptionsPanelProps {
  schoolId: string;
  isPlatformAdmin: boolean;
  enableOnlinePayments?: boolean;
  plans: ExtendedPlan[];
  subscriptions: ExtendedSubscription[];
  payments: ExtendedPayment[];
  paymentsPagination?: DataTablePagination;
  busy: boolean;
  fetching?: boolean;
  onSetBusy: (busy: boolean) => void;
  onReload: () => Promise<void>;
  onFeedback: (fb: FeedbackState | null) => void;
}

/** Commercial plans subscription creator, payment reference generator, IBAN reconciliation, and ledger. */
export default function SubscriptionsPanel({
  schoolId,
  isPlatformAdmin,
  enableOnlinePayments = true,
  plans,
  subscriptions,
  payments,
  paymentsPagination,
  busy,
  fetching = false,
  onSetBusy,
  onReload,
  onFeedback,
}: SubscriptionsPanelProps) {
  const allowOnline = isPlatformAdmin || enableOnlinePayments;
  const [selectedPlan, setSelectedPlan] = useState<CommercialPlan['code']>('ESSENCIAL');
  const [payMethod, setPayMethod] = useState<PayMethod>(
    allowOnline ? 'MULTICAIXA_EXPRESS' : 'BANK_TRANSFER'
  );

  useEffect(() => {
    if (!allowOnline && payMethod !== 'BANK_TRANSFER') {
      setPayMethod('BANK_TRANSFER');
    }
  }, [allowOnline, payMethod]);
  const [customerPhone, setCustomerPhone] = useState('');
  const [sandboxConfirmPayment, setSandboxConfirmPayment] = useState<ExtendedPayment | null>(null);
  const [ibanConfirmPayment, setIbanConfirmPayment] = useState<ExtendedPayment | null>(null);
  const [subTab, setSubTab] = useState<'subs' | 'payments'>('subs');
  const [createSubOpen, setCreateSubOpen] = useState(false);

  const handleCreateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolId) {
      onFeedback({ type: 'error', message: 'Selecione primeiro uma escola na barra superior.' });
      return;
    }
    onSetBusy(true);
    onFeedback(null);
    try {
      const created = await apiJson<ExtendedSubscription>('/billing/subscriptions/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ school: schoolId, plan_code: selectedPlan }),
      });
      onFeedback({
        type: 'success',
        message: `Subscrição ${created.plan_label} criada (${formatAOA(
          created.annual_price_aoa
        )}). Pode agora gerar a referência de pagamento.`,
      });
      setCreateSubOpen(false);
      await onReload();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      onSetBusy(false);
    }
  };

  const handleInitiatePayment = async (subscriptionId: string) => {
    if (payMethod !== 'BANK_TRANSFER' && !customerPhone.trim()) {
      onFeedback({
        type: 'error',
        message: `Indique o telemóvel associado ao ${PAY_METHOD_SHORT[payMethod]} antes de gerar a referência.`,
      });
      return;
    }
    onSetBusy(true);
    onFeedback(null);
    try {
      const payment = await apiJson<ExtendedPayment>('/billing/payments/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: subscriptionId,
          payment_method: payMethod,
          customer_phone: payMethod === 'BANK_TRANSFER' ? '' : customerPhone.trim(),
        }),
      });
      onFeedback({
        type: 'success',
        message: `Referência ${payment.reference} gerada (${payment.method_label} · ${formatAOA(
          payment.amount_aoa
        )}).`,
      });
      await onReload();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      onSetBusy(false);
    }
  };

  const executeSandboxConfirm = async () => {
    if (!sandboxConfirmPayment) return;
    onSetBusy(true);
    onFeedback(null);
    try {
      const res = await apiJson<{ invoice: AGTInvoice }>(
        `/billing/payments/${sandboxConfirmPayment.id}/sandbox-confirm/`,
        { method: 'POST' }
      );
      onFeedback({
        type: 'success',
        message: `Pagamento confirmado em Sandbox! Subscrição ativada e Fatura AGT ${res.invoice.invoice_number} emitida.`,
      });
      setSandboxConfirmPayment(null);
      await onReload();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      onSetBusy(false);
    }
  };

  const executeIbanConfirm = async () => {
    if (!ibanConfirmPayment) return;
    onSetBusy(true);
    onFeedback(null);
    try {
      const res = await apiJson<{ invoice: AGTInvoice }>(
        `/billing/payments/${ibanConfirmPayment.id}/confirm-iban/`,
        { method: 'POST' }
      );
      onFeedback({
        type: 'success',
        message: `Transferência IBAN reconciliada! Subscrição ativada e Fatura AGT ${res.invoice.invoice_number} emitida.`,
      });
      setIbanConfirmPayment(null);
      await onReload();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      onSetBusy(false);
    }
  };

  const handleUploadIbanProof = async (payment: ExtendedPayment, file: File) => {
    onSetBusy(true);
    onFeedback(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await authFetch(`/billing/payments/${payment.id}/transfer-proof/`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Não foi possível enviar o comprovativo IBAN.');
      onFeedback({
        type: 'success',
        message: `Comprovativo bancário anexado à referência ${payment.reference}.`,
      });
      await onReload();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      onSetBusy(false);
    }
  };

  const handleOpenIbanProof = async (payment: ExtendedPayment) => {
    if (!payment.transfer_proof_path) return;
    try {
      await openProtectedDocument(payment.transfer_proof_path);
    } catch (err: any) {
      onFeedback({
        type: 'error',
        message: err.message || 'Não foi possível abrir o comprovativo bancário.',
      });
    }
  };

  const paymentsCount = paymentsPagination?.totalCount ?? payments.length;
  const tabItems: TabOption<'subs' | 'payments'>[] = [
    { id: 'subs', label: 'Subscrições Ativas', badge: subscriptions.length },
    { id: 'payments', label: 'Histórico MCX / KWiK / IBAN', badge: paymentsCount },
  ];

  const subscriptionFormNode = (
    <SubscriptionForm
      schoolId={schoolId}
      plans={plans}
      selectedPlan={selectedPlan}
      payMethod={payMethod}
      allowOnlinePayments={allowOnline}
      customerPhone={customerPhone}
      busy={busy}
      onChangePlan={setSelectedPlan}
      onChangePayMethod={setPayMethod}
      onChangePhone={setCustomerPhone}
      onSubmit={handleCreateSubscription}
    />
  );

  return (
    <Card padding="md" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-stone-900">
            Planos Comerciais &amp; Pagamentos em Kwanzas (MCX / KWiK / IBAN)
          </h2>
          <p className="text-xs text-stone-600">
            Subscrição institucional em AOA com emissão automática de Fatura Eletrónica AGT após
            liquidação.
          </p>
        </div>
        {subscriptions.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={!schoolId || busy}
            onClick={() => setCreateSubOpen(true)}
            leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Nova Subscrição
          </Button>
        )}
      </div>

      {subscriptions.length === 0 ? (
        subscriptionFormNode
      ) : (
        <>
          <Tabs
            items={tabItems}
            value={subTab}
            onChange={setSubTab}
            ariaLabel="Subsecções de subscrições e pagamentos em Kwanzas"
            idPrefix="subscriptions-panel"
            variant="underline"
          />

          <TabPanel idPrefix="subscriptions-panel" tabId="subs" active={subTab === 'subs'}>
            <SubscriptionsTable
              subscriptions={subscriptions}
              payMethod={payMethod}
              busy={busy}
              fetching={fetching}
              onInitiatePayment={handleInitiatePayment}
            />
          </TabPanel>

          <TabPanel idPrefix="subscriptions-panel" tabId="payments" active={subTab === 'payments'}>
            <PaymentsTable
              payments={payments}
              pagination={paymentsPagination}
              isPlatformAdmin={isPlatformAdmin}
              busy={busy}
              fetching={fetching}
              onRequestSandboxConfirm={setSandboxConfirmPayment}
              onRequestIbanConfirm={setIbanConfirmPayment}
              onUploadIbanProof={handleUploadIbanProof}
              onOpenIbanProof={handleOpenIbanProof}
            />
          </TabPanel>
        </>
      )}

      <Modal
        open={createSubOpen}
        onClose={() => !busy && setCreateSubOpen(false)}
        title="Nova Subscrição Institucional"
        description="Selecione o plano comercial em Kwanzas e o método preferencial para gerar a cobrança."
        size="lg"
      >
        {subscriptionFormNode}
      </Modal>

      <ConfirmModal
        open={Boolean(sandboxConfirmPayment)}
        onClose={() => setSandboxConfirmPayment(null)}
        onConfirm={executeSandboxConfirm}
        loading={busy}
        title="Confirmar liquidação em modo Sandbox?"
        description={
          sandboxConfirmPayment
            ? `Referência ${sandboxConfirmPayment.reference} (${formatAOA(
                sandboxConfirmPayment.amount_aoa
              )}). Esta ação ativa a subscrição e emite uma Fatura Eletrónica AGT sequencial irreversível.`
            : ''
        }
        confirmLabel="Confirmar e Emitir Fatura AGT"
      />

      <ConfirmModal
        open={Boolean(ibanConfirmPayment)}
        onClose={() => setIbanConfirmPayment(null)}
        onConfirm={executeIbanConfirm}
        loading={busy}
        title="Reconciliar transferência bancária (IBAN)?"
        description={
          ibanConfirmPayment
            ? `Referência ${ibanConfirmPayment.reference} (${formatAOA(
                ibanConfirmPayment.amount_aoa
              )}). Confirme apenas após conferir a entrada bancária ou o comprovativo anexado.`
            : ''
        }
        confirmLabel="Validar Transferência IBAN"
      />
    </Card>
  );
}
