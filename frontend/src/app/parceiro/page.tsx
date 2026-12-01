'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Camera, QrCode, ShieldCheck, Store, TicketCheck } from 'lucide-react';
import QrCameraScannerModal from '@/components/qr/QrCameraScannerModal';
import {
  AlertBanner,
  Button,
  Card,
  FormField,
  Input,
  Select,
  StatusBadge,
} from '@/components/ui';
import { API_BASE } from '@/lib/auth';
import { extractPassportToken } from '@/lib/passportQr';

interface PartnerOfferItem {
  id: string;
  title: string;
  discount_label: string;
  price_aoa: string;
}

interface PartnerSessionData {
  partner: {
    id: string;
    name: string;
    category: string;
    discount_label: string;
    eligible_roles: string[];
  };
  offers: PartnerOfferItem[];
  recent_redemptions: {
    id: string;
    voucher_code: string;
    offer_title: string;
    user_email: string;
    school_name: string;
    redeemed_at: string;
    redeemed_in_store_at: string | null;
  }[];
}

/** Lightweight POS verification mini-portal for Angolan commercial partners (bookstores, telecoms, cinemas). */
export default function PartnerPOSPortalPage() {
  const [apiKey, setApiKey] = useState('');
  const [partnerData, setPartnerData] = useState<PartnerSessionData | null>(null);
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [voucherCode, setVoucherCode] = useState('');
  const [passportToken, setPassportToken] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const loadPartnerSession = async (keyOverride?: string) => {
    const key = (keyOverride ?? apiKey).trim();
    if (!key) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/benefits/pos/partner/`, {
        headers: { 'X-Partner-Api-Key': key },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'API Key de parceiro inválida.');
      setPartnerData(data);
      if (data.offers?.length > 0 && !selectedOfferId) {
        setSelectedOfferId(data.offers[0].id);
      }
      setFeedback({ type: 'success', message: `Sessão POS ligada a ${data.partner.name}.` });
    } catch (err: any) {
      setPartnerData(null);
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleValidateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim() || !voucherCode.trim()) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/benefits/pos/validate-voucher/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Partner-Api-Key': apiKey.trim(),
        },
        body: JSON.stringify({ voucher_code: voucherCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Voucher inválido.');
      setVoucherCode('');
      setFeedback({
        type: 'success',
        message: `Voucher ${data.redemption?.voucher_code} validado na loja para ${data.redemption?.user_email} (${data.redemption?.offer_title}).`,
      });
      await loadPartnerSession();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleRedeemQr = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedToken = extractPassportToken(passportToken);
    if (!apiKey.trim() || !selectedOfferId || !normalizedToken) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/benefits/redeem/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Partner-Api-Key': apiKey.trim(),
        },
        body: JSON.stringify({
          offer_id: selectedOfferId,
          passport_token: normalizedToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Cartão académico inválido ou suspenso.');
      setPassportToken('');
      setFeedback({
        type: 'success',
        message: `Desconto aplicado em loja! Código emitido: ${data.voucher_code} (${data.user_email}).`,
      });
      await loadPartnerSession();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-stone-50 text-stone-900 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <StatusBadge tone="brand">Clube Nacional de Benefícios · POS</StatusBadge>
            <h1 className="text-2xl font-bold text-stone-900 mt-1">
              Balcão de Validação para Parceiros EduLink
            </h1>
            <p className="text-xs sm:text-sm text-stone-600">
              Livrarias, operadoras, cinemas e papelarias podem validar vouchers ou Cartões QR
              instantaneamente sem integração técnica prévia.
            </p>
          </div>
          <Link href="/" className="text-xs font-semibold text-teal-700 hover:underline">
            Voltar à EduLink
          </Link>
        </div>

        {feedback && (
          <AlertBanner tone={feedback.type === 'success' ? 'success' : 'error'}>
            {feedback.message}
          </AlertBanner>
        )}

        <Card padding="md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadPartnerSession();
            }}
            className="flex flex-col sm:flex-row gap-3 items-end"
          >
            <FormField
              id="pos-api-key"
              label="Chave de API do Parceiro (X-Partner-Api-Key)"
              required
              className="flex-1 w-full"
            >
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  type="password"
                  required
                  mono
                  aria-describedby={describedBy}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="edulink_pos_..."
                />
              )}
            </FormField>
            <Button
              type="submit"
              loading={loading}
              leftIcon={<Store className="h-4 w-4" aria-hidden="true" />}
            >
              Ligar Balcão
            </Button>
          </form>
        </Card>

        {partnerData && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card padding="md" className="space-y-4">
              <div className="flex items-center gap-2">
                <TicketCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <h2 className="text-sm font-bold text-stone-900">
                  1. Validar Voucher do Portal
                </h2>
              </div>
              <form onSubmit={handleValidateVoucher} className="space-y-3">
                <FormField id="pos-voucher-code" label="Código do Voucher" required>
                  {({ id, describedBy }) => (
                    <Input
                      id={id}
                      required
                      mono
                      aria-describedby={describedBy}
                      value={voucherCode}
                      onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                      placeholder="EDULINK-A1B2C3D4"
                    />
                  )}
                </FormField>
                <Button type="submit" fullWidth loading={loading}>
                  Confirmar Uso na Loja
                </Button>
              </form>
            </Card>

            <Card padding="md" className="space-y-4">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <h2 className="text-sm font-bold text-stone-900">
                  2. Resgatar via QR / Passaporte JWT
                </h2>
              </div>
              <form onSubmit={handleRedeemQr} className="space-y-3">
                <FormField id="pos-offer-id" label="Benefício / Campanha" required>
                  {({ id, describedBy }) => (
                    <Select
                      id={id}
                      aria-describedby={describedBy}
                      value={selectedOfferId}
                      onChange={(e) => setSelectedOfferId(e.target.value)}
                    >
                      {partnerData.offers.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.title} ({o.discount_label})
                        </option>
                      ))}
                    </Select>
                  )}
                </FormField>
                <FormField id="pos-qr-token" label="URL do QR Code ou Token JWT" required>
                  {({ id, describedBy }) => (
                    <Input
                      id={id}
                      required
                      mono
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-describedby={describedBy}
                      value={passportToken}
                      onChange={(e) => setPassportToken(e.target.value)}
                      placeholder="https://.../verify?token=eyJ... ou eyJ..."
                    />
                  )}
                </FormField>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => setScannerOpen(true)}
                    leftIcon={<Camera className="h-4 w-4" aria-hidden="true" />}
                  >
                    Ler QR com Câmara
                  </Button>
                  <Button type="submit" variant="secondary" className="min-h-11" loading={loading}>
                    Validar Cartão
                  </Button>
                </div>
              </form>
            </Card>

            <Card padding="md" className="md:col-span-2 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-stone-900">
                    Últimos Resgates em {partnerData.partner.name}
                  </h2>
                </div>
                <StatusBadge tone="success" dot>
                  Ativo
                </StatusBadge>
              </div>
              {partnerData.recent_redemptions.length === 0 ? (
                <p className="text-xs text-stone-500">Ainda sem resgates registados.</p>
              ) : (
                <div className="divide-y divide-stone-200 text-xs">
                  {partnerData.recent_redemptions.map((item) => (
                    <div key={item.id} className="py-2 flex flex-wrap justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-teal-800">{item.voucher_code}</span>{' '}
                        · {item.offer_title} ({item.user_email})
                      </div>
                      <span className="text-stone-500">
                        {item.school_name}
                        {item.redeemed_in_store_at ? ' · Confirmado na loja' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
      <QrCameraScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(_, extractedToken) => {
          setPassportToken(extractedToken);
          setFeedback({
            type: 'success',
            message: 'QR Code do Cartão Académico lido pela câmara. Prima "Validar Cartão" para confirmar.',
          });
        }}
      />
    </main>
  );
}
