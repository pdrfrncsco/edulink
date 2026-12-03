'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Gift, Ticket, WifiOff } from 'lucide-react';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Modal,
  Select,
  ServiceBrandMark,
  StatusBadge,
  TabPanel,
  Tabs,
  type TabOption,
} from '@/components/ui';
import { authFetch } from '@/lib/auth';
import { formatAOA } from '@/lib/formatters';
import BenefitsWalletPanel from './BenefitsWalletPanel';
import type {
  CatalogOffer,
  PaymentChannel,
  RedemptionItem,
  StudentPaymentItem,
} from './types';

interface BenefitsTabProps {
  offers: CatalogOffer[];
  isSuspended: boolean;
  isOffline?: boolean;
  enableOnlinePayments: boolean;
  onGoToApps: () => void;
}

type ClubSubTab = 'offers' | 'wallet';

/** Angola Benefits Club offers, Kwanza (MCX / KWiK) checkout modal, and voucher/payment wallet tabs. */
export default function BenefitsTab({
  offers,
  isSuspended,
  isOffline = false,
  enableOnlinePayments,
  onGoToApps,
}: BenefitsTabProps) {
  const [clubTab, setClubTab] = useState<ClubSubTab>('offers');
  const [benefitNotice, setBenefitNotice] = useState('');
  const [benefitError, setBenefitError] = useState('');
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [checkoutOffer, setCheckoutOffer] = useState<CatalogOffer | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentChannel>('MULTICAIXA_EXPRESS');
  const [payPhone, setPayPhone] = useState('');
  const [vouchers, setVouchers] = useState<RedemptionItem[]>([]);
  const [payments, setPayments] = useState<StudentPaymentItem[]>([]);
  const [walletLoading, setWalletLoading] = useState(false);

  const loadWallet = useCallback(async () => {
    if (isOffline) return;
    setWalletLoading(true);
    try {
      const [redRes, payRes] = await Promise.all([
        authFetch('/benefits/redemptions/'),
        authFetch('/billing/payments/'),
      ]);
      if (redRes.ok) {
        const redData = await redRes.json();
        setVouchers(Array.isArray(redData) ? redData : redData.results || []);
      }
      if (payRes.ok) {
        const payData = await payRes.json();
        setPayments(Array.isArray(payData) ? payData : payData.results || []);
      }
    } catch {
      // Offline fallback: preserve previously loaded wallet items.
    } finally {
      setWalletLoading(false);
    }
  }, [isOffline]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const handleRedeemFreeOffer = async (offer: CatalogOffer) => {
    if (isOffline) {
      setBenefitError('Ligue-se à internet para emitir um voucher junto deste parceiro.');
      return;
    }
    setRedeemingId(offer.id);
    setBenefitError('');
    setBenefitNotice('');
    try {
      const redeemRes = await authFetch('/benefits/redeem/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offer_id: offer.id }),
      });
      const redeemData = await redeemRes.json();
      if (!redeemRes.ok) throw new Error(redeemData.detail || 'Erro ao resgatar benefício.');
      setBenefitNotice(
        `Voucher ${redeemData.voucher_code} emitido para ${offer.partner_name} (${offer.title}).`
      );
      loadWallet();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao processar vantagem.';
      setBenefitError(msg);
    } finally {
      setRedeemingId(null);
    }
  };

  const handlePaidCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutOffer) return;
    if (isOffline) {
      setBenefitError('Ligue-se à internet para gerar referências Multicaixa Express ou KWiK.');
      return;
    }
    if (!payPhone.trim()) {
      setBenefitError(
        'Indique o número de telemóvel associado ao Multicaixa Express ou KWiK.'
      );
      return;
    }

    setRedeemingId(checkoutOffer.id);
    setBenefitError('');
    setBenefitNotice('');
    try {
      const payRes = await authFetch('/billing/payments/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          benefit_offer: checkoutOffer.id,
          payment_method: payMethod,
          customer_phone: payPhone.trim(),
        }),
      });
      const payData = await payRes.json();
      if (!payRes.ok) throw new Error(payData.detail || 'Erro ao gerar referência de pagamento.');
      setBenefitNotice(
        `Referência ${payData.reference} gerada (${
          payMethod === 'KWIK' ? 'KWiK' : 'Multicaixa Express'
        } · ${formatAOA(checkoutOffer.price_aoa)}) para ${checkoutOffer.partner_name}.`
      );
      setCheckoutOffer(null);
      setPayPhone('');
      loadWallet();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao iniciar pagamento.';
      setBenefitError(msg);
    } finally {
      setRedeemingId(null);
    }
  };

  const tabItems: TabOption<ClubSubTab>[] = [
    {
      id: 'offers',
      label: 'Parceiros & Ofertas',
      badge: offers.length,
      icon: <Gift className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'wallet',
      label: 'Carteira & Pagamentos',
      badge: vouchers.length + payments.length,
      icon: <Ticket className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  return (
    <Card padding="sm" className="space-y-4" aria-labelledby="club-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="club-heading"
          className="font-heading text-xs font-bold uppercase tracking-wider text-stone-700"
        >
          Clube de Benefícios
        </h2>
        {isOffline && (
          <StatusBadge tone="warning">
            <span className="inline-flex items-center gap-1">
              <WifiOff className="h-3 w-3 shrink-0" aria-hidden="true" />
              Sem rede
            </span>
          </StatusBadge>
        )}
      </div>

      {benefitNotice && (
        <AlertBanner
          tone="success"
          onDismiss={() => setBenefitNotice('')}
          action={
            clubTab !== 'wallet' ? (
              <Button type="button" size="sm" variant="outline" onClick={() => setClubTab('wallet')}>
                Ver na Carteira
              </Button>
            ) : undefined
          }
        >
          {benefitNotice}
        </AlertBanner>
      )}
      {benefitError && (
        <AlertBanner tone="error" onDismiss={() => setBenefitError('')}>
          {benefitError}
        </AlertBanner>
      )}

      <Tabs
        items={tabItems}
        value={clubTab}
        onChange={setClubTab}
        ariaLabel="Subsecções do Clube de Benefícios e Carteira Digital"
        idPrefix="portal-benefits"
        variant="pills"
        className="w-full"
      />

      <TabPanel idPrefix="portal-benefits" tabId="offers" active={clubTab === 'offers'}>
        {offers.length === 0 ? (
          isOffline ? (
            <EmptyState
              compact
              title="Benefícios indisponíveis offline"
              description="Ligue o Wi-Fi ou dados móveis para consultar parceiros locais e resgatar vouchers. O Cartão QR continua acessível offline."
            />
          ) : (
            <EmptyState
              compact
              title="Novos parceiros locais em ativação na sua província"
              description="Entretanto, já pode aceder gratuitamente às ferramentas globais (Google, Microsoft, Canva, GitHub) no separador Apps ou apresentar o seu QR Code em estabelecimentos parceiros."
              action={
                <Button type="button" size="sm" onClick={onGoToApps}>
                  Ver Apps &amp; Benefícios Globais
                </Button>
              }
            />
          )
        ) : (
          <ul className="space-y-2.5">
            {offers.map((offer) => {
              const isPaid = Number.parseFloat(offer.price_aoa || '0') > 0;
              const blockedOnlinePay = isPaid && !enableOnlinePayments;
              return (
                <li
                  key={offer.id}
                  className="rounded-xl border border-stone-200/90 bg-white p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ServiceBrandMark
                      name={offer.partner_name}
                      logoUrl={offer.partner_logo_url}
                      serviceKey={offer.partner_service_key}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-stone-900 truncate">{offer.partner_name}</p>
                      <p className="text-[11px] text-stone-600 truncate">
                        {offer.title} · {offer.discount_label || offer.partner_discount}
                      </p>
                    </div>
                  </div>
                  {blockedOnlinePay ? (
                    <StatusBadge tone="neutral">Disponível no balcão QR</StatusBadge>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      loading={redeemingId === offer.id}
                      disabled={isSuspended || isOffline}
                      onClick={() =>
                        isPaid ? setCheckoutOffer(offer) : handleRedeemFreeOffer(offer)
                      }
                      className="shrink-0 min-h-[44px]"
                    >
                      {isPaid ? formatAOA(offer.price_aoa) : 'Resgatar'}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </TabPanel>

      <TabPanel idPrefix="portal-benefits" tabId="wallet" active={clubTab === 'wallet'}>
        <BenefitsWalletPanel
          embedded
          isOffline={isOffline}
          vouchers={vouchers}
          payments={payments}
          loading={walletLoading}
          onRefresh={loadWallet}
        />
      </TabPanel>

      <Modal
        open={Boolean(checkoutOffer)}
        onClose={() => {
          if (redeemingId) return;
          setCheckoutOffer(null);
          setPayPhone('');
        }}
        eyebrow={checkoutOffer?.partner_name}
        title={checkoutOffer ? `Pagar ${checkoutOffer.title}` : 'Pagamento em Kwanzas'}
        description={
          checkoutOffer
            ? `Total a liquidar: ${formatAOA(checkoutOffer.price_aoa)} via Multicaixa Express ou KWiK.`
            : undefined
        }
        size="sm"
      >
        {checkoutOffer && (
          <form onSubmit={handlePaidCheckout} className="space-y-4">
            <div className="flex items-center gap-2.5 rounded-xl bg-stone-50 border border-stone-200 p-3">
              <ServiceBrandMark
                name={checkoutOffer.partner_name}
                logoUrl={checkoutOffer.partner_logo_url}
                serviceKey={checkoutOffer.partner_service_key}
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-stone-900 truncate">
                  {checkoutOffer.partner_name}
                </p>
                <p className="text-xs tabular-nums text-teal-800 font-semibold">
                  {formatAOA(checkoutOffer.price_aoa)}
                </p>
              </div>
            </div>

            <FormField id="portal-pay-method" label="Canal de Pagamento">
              {({ id, describedBy, invalid }) => (
                <Select
                  id={id}
                  invalid={invalid}
                  aria-describedby={describedBy}
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentChannel)}
                >
                  <option value="MULTICAIXA_EXPRESS">Multicaixa Express</option>
                  <option value="KWIK">KWiK Instantâneo</option>
                </Select>
              )}
            </FormField>

            <FormField id="portal-pay-phone" label="Telemóvel MCX / KWiK" required>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="tel"
                  required
                  invalid={invalid}
                  aria-describedby={describedBy}
                  autoComplete="tel"
                  placeholder="+244 923 000 000"
                  value={payPhone}
                  onChange={(e) => setPayPhone(e.target.value)}
                />
              )}
            </FormField>

            <div className="flex flex-wrap gap-2 justify-end pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(redeemingId)}
                onClick={() => {
                  setCheckoutOffer(null);
                  setPayPhone('');
                }}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                loading={redeemingId === checkoutOffer.id}
                disabled={isOffline}
              >
                Gerar Referência
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </Card>
  );
}
