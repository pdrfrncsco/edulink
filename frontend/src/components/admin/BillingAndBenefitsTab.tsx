'use client';

import React, { useEffect, useState } from 'react';
import { StatusBadge, TabPanel, Tabs } from '@/components/ui';
import type { AuthUser } from '@/lib/auth';
import AGTInvoicesPanel from './billing/AGTInvoicesPanel';
import BenefitsCatalogPanel from './billing/BenefitsCatalogPanel';
import SubscriptionsPanel from './billing/SubscriptionsPanel';
import type {
  ExtendedPayment,
  ExtendedPlan,
  ExtendedSubscription,
  SubTab,
} from './billing/types';
import {
  apiJson,
  type AGTInvoice,
  type BenefitOffer,
  type BenefitPartner,
  type FeedbackState,
  type School,
} from './types';

interface BillingAndBenefitsTabProps {
  schoolId: string;
  schools?: School[];
  userRole: AuthUser['role'];
  onFeedback: (fb: FeedbackState | null) => void;
  enableBenefitsClub?: boolean;
  enableOnlinePayments?: boolean;
}

/** Commercial subscriptions, electronic AGT invoicing, and Benefits Club orchestrator. */
export default function BillingAndBenefitsTab({
  schoolId,
  schools = [],
  userRole,
  onFeedback,
  enableBenefitsClub = true,
  enableOnlinePayments = true,
}: BillingAndBenefitsTabProps) {
  const isPlatformAdmin = userRole === 'PLATFORM_ADMIN';
  const showBenefitsSection = isPlatformAdmin || enableBenefitsClub;
  const allowOnlinePayments = isPlatformAdmin || enableOnlinePayments;

  const [activeSubTab, setActiveSubTab] = useState<SubTab>('billing');
  const [plans, setPlans] = useState<ExtendedPlan[]>([]);
  const [subscriptions, setSubscriptions] = useState<ExtendedSubscription[]>([]);
  const [payments, setPayments] = useState<ExtendedPayment[]>([]);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [paymentsTotal, setPaymentsTotal] = useState(0);
  const [invoices, setInvoices] = useState<AGTInvoice[]>([]);
  const [invoicesPage, setInvoicesPage] = useState(1);
  const [invoicesTotal, setInvoicesTotal] = useState(0);
  const [partners, setPartners] = useState<BenefitPartner[]>([]);
  const [offers, setOffers] = useState<BenefitOffer[]>([]);
  const [busy, setBusy] = useState(false);
  const [fetchingCatalogs, setFetchingCatalogs] = useState(true);
  const [fetchingBilling, setFetchingBilling] = useState(true);

  const loadGlobalCatalogs = async () => {
    setFetchingCatalogs(true);
    try {
      const planRes = await apiJson<ExtendedPlan[]>('/billing/plans/');
      setPlans(Array.isArray(planRes) ? planRes : []);
      if (showBenefitsSection) {
        const [partRes, offerRes] = await Promise.all([
          apiJson<{ results?: BenefitPartner[] } | BenefitPartner[]>('/benefits/partners/'),
          apiJson<{ results?: BenefitOffer[] } | BenefitOffer[]>('/benefits/offers/'),
        ]);
        setPartners(Array.isArray(partRes) ? partRes : partRes.results || []);
        setOffers(Array.isArray(offerRes) ? offerRes : offerRes.results || []);
      } else {
        setPartners([]);
        setOffers([]);
      }
    } catch (err: any) {
      onFeedback({
        type: 'error',
        message: err.message || 'Erro ao carregar planos e benefícios.',
      });
    } finally {
      setFetchingCatalogs(false);
    }
  };

  const buildBillingQs = (page: number) => {
    const params = new URLSearchParams({ page: String(page) });
    if (schoolId) params.set('school', schoolId);
    return `?${params.toString()}`;
  };

  const loadSchoolBilling = async (nextPayPage = paymentsPage, nextInvPage = invoicesPage) => {
    setFetchingBilling(true);
    try {
      const subQs = schoolId ? `?school=${encodeURIComponent(schoolId)}` : '';
      const [subRes, payRes, invRes] = await Promise.all([
        apiJson<{ results?: ExtendedSubscription[] } | ExtendedSubscription[]>(
          `/billing/subscriptions/${subQs}`
        ),
        apiJson<{ count?: number; results?: ExtendedPayment[] } | ExtendedPayment[]>(
          `/billing/payments/${buildBillingQs(nextPayPage)}`
        ),
        apiJson<{ count?: number; results?: AGTInvoice[] } | AGTInvoice[]>(
          `/billing/invoices/${buildBillingQs(nextInvPage)}`
        ),
      ]);

      setSubscriptions(Array.isArray(subRes) ? subRes : subRes.results || []);

      if (Array.isArray(payRes)) {
        setPayments(payRes);
        setPaymentsTotal(payRes.length);
      } else {
        const payList = payRes.results || [];
        setPayments(payList);
        setPaymentsTotal(payRes.count ?? payList.length);
      }
      setPaymentsPage(nextPayPage);

      if (Array.isArray(invRes)) {
        setInvoices(invRes);
        setInvoicesTotal(invRes.length);
      } else {
        const invList = invRes.results || [];
        setInvoices(invList);
        setInvoicesTotal(invRes.count ?? invList.length);
      }
      setInvoicesPage(nextInvPage);
    } catch (err: any) {
      onFeedback({
        type: 'error',
        message: err.message || 'Erro ao carregar faturação da escola.',
      });
    } finally {
      setFetchingBilling(false);
    }
  };

  useEffect(() => {
    loadGlobalCatalogs();
  }, []);

  useEffect(() => {
    loadSchoolBilling(1, 1);
  }, [schoolId]);

  useEffect(() => {
    if (!showBenefitsSection && activeSubTab === 'benefits') {
      setActiveSubTab('billing');
    }
  }, [showBenefitsSection, activeSubTab]);

  const tabItems: { id: SubTab; label: string; badge: number }[] = [
    { id: 'billing', label: 'Planos & Pagamentos', badge: subscriptions.length },
    { id: 'invoices', label: 'Faturas AGT', badge: invoicesTotal || invoices.length },
    ...(showBenefitsSection
      ? [{ id: 'benefits' as SubTab, label: 'Clube de Benefícios', badge: partners.length }]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          idPrefix="billing-subtab"
          ariaLabel="Secções financeiras e benefícios"
          variant="pills"
          items={tabItems}
          value={activeSubTab}
          onChange={setActiveSubTab}
        />

        {isPlatformAdmin && !schoolId && activeSubTab !== 'benefits' && (
          <StatusBadge tone="warning" className="whitespace-normal">
            A exibir todas as escolas. Selecione uma na barra superior para filtrar ou contratar
            plano
          </StatusBadge>
        )}
      </div>

      <TabPanel idPrefix="billing-subtab" tabId="billing" active={activeSubTab === 'billing'}>
        <SubscriptionsPanel
          schoolId={schoolId}
          isPlatformAdmin={isPlatformAdmin}
          enableOnlinePayments={allowOnlinePayments}
          plans={plans}
          subscriptions={subscriptions}
          payments={payments}
          paymentsPagination={{
            page: paymentsPage,
            pageSize: 50,
            totalCount: paymentsTotal,
            onPageChange: (nextPage) => loadSchoolBilling(nextPage, invoicesPage),
          }}
          busy={busy}
          fetching={fetchingBilling}
          onSetBusy={setBusy}
          onReload={() => loadSchoolBilling(paymentsPage, invoicesPage)}
          onFeedback={onFeedback}
        />
      </TabPanel>

      <TabPanel idPrefix="billing-subtab" tabId="invoices" active={activeSubTab === 'invoices'}>
        <AGTInvoicesPanel
          invoices={invoices}
          schools={schools}
          selectedSchoolId={schoolId}
          pagination={{
            page: invoicesPage,
            pageSize: 50,
            totalCount: invoicesTotal,
            onPageChange: (nextPage) => loadSchoolBilling(paymentsPage, nextPage),
          }}
          isPlatformAdmin={isPlatformAdmin}
          busy={busy}
          fetching={fetchingBilling}
          onSetBusy={setBusy}
          onFeedback={onFeedback}
        />
      </TabPanel>

      {showBenefitsSection && (
        <TabPanel idPrefix="billing-subtab" tabId="benefits" active={activeSubTab === 'benefits'}>
          <BenefitsCatalogPanel
            isPlatformAdmin={isPlatformAdmin}
            partners={partners}
            offers={offers}
            busy={busy}
            fetching={fetchingCatalogs}
            onSetBusy={setBusy}
            onReload={loadGlobalCatalogs}
            onFeedback={onFeedback}
          />
        </TabPanel>
      )}
    </div>
  );
}
