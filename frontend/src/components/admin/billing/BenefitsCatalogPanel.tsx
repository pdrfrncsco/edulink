'use client';

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  AlertBanner,
  Button,
  Card,
  ConfirmModal,
  CopyButton,
  LogoUploaderStudio,
  Modal,
  StatusBadge,
} from '@/components/ui';
import { apiJson, type BenefitOffer, type BenefitPartner, type FeedbackState } from '../types';
import BenefitOfferForm from './BenefitOfferForm';
import BenefitPartnerForm from './BenefitPartnerForm';
import BenefitsPartnersTable from './BenefitsPartnersTable';

interface BenefitsCatalogPanelProps {
  isPlatformAdmin: boolean;
  partners: BenefitPartner[];
  offers: BenefitOffer[];
  busy: boolean;
  fetching?: boolean;
  onSetBusy: (busy: boolean) => void;
  onReload: () => Promise<void>;
  onFeedback: (fb: FeedbackState | null) => void;
}

/** Angola Benefits Club catalog and Platform-Admin-restricted logo & POS key management. */
export default function BenefitsCatalogPanel({
  isPlatformAdmin,
  partners,
  offers,
  busy,
  fetching = false,
  onSetBusy,
  onReload,
  onFeedback,
}: BenefitsCatalogPanelProps) {
  const [partnerKind, setPartnerKind] = useState<'PARTNER' | 'DIGITAL_SERVICE'>('PARTNER');
  const [serviceKey, setServiceKey] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [partnerCategory, setPartnerCategory] = useState<BenefitPartner['category']>('TELECOM');
  const [partnerDiscount, setPartnerDiscount] = useState('');
  const [partnerLogoFile, setPartnerLogoFile] = useState<File | null>(null);

  const [generatedApiKey, setGeneratedApiKey] = useState<{
    partnerName: string;
    apiKey: string;
  } | null>(null);
  const [rotateTargetPartner, setRotateTargetPartner] = useState<BenefitPartner | null>(null);
  const [logoModalPartner, setLogoModalPartner] = useState<BenefitPartner | null>(null);
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const [offerModalOpen, setOfferModalOpen] = useState(false);

  const [offerPartnerId, setOfferPartnerId] = useState('');
  const [offerTitle, setOfferTitle] = useState('');
  const [offerPromo, setOfferPromo] = useState('');
  const [offerPrice, setOfferPrice] = useState('0.00');

  useEffect(() => {
    if (partners.length > 0 && !offerPartnerId) {
      setOfferPartnerId(partners[0].id);
    }
  }, [partners, offerPartnerId]);

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    onSetBusy(true);
    onFeedback(null);
    try {
      const partner = await apiJson<BenefitPartner>('/benefits/partners/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: partnerName.trim(),
          partner_kind: partnerKind,
          service_key: partnerKind === 'DIGITAL_SERVICE' ? serviceKey : '',
          category: partnerCategory,
          discount_label: partnerDiscount.trim(),
          eligible_roles: ['STUDENT', 'TEACHER'],
        }),
      });

      if (partnerLogoFile) {
        const fd = new FormData();
        fd.append('logo', partnerLogoFile);
        await apiJson<BenefitPartner>(`/benefits/partners/${partner.id}/logo/`, {
          method: 'POST',
          body: fd,
        });
      }

      setPartnerName('');
      setPartnerDiscount('');
      setServiceKey('');
      setPartnerLogoFile(null);
      setOfferPartnerId(partner.id);
      onFeedback({
        type: 'success',
        message: `${partnerKind === 'DIGITAL_SERVICE' ? 'Serviço digital' : 'Parceiro'} "${partner.name}" registado no catálogo EduLink.`,
      });
      setPartnerModalOpen(false);
      await onReload();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Não foi possível concluir o registo.';
      onFeedback({ type: 'error', message: msg });
    } finally {
      onSetBusy(false);
    }
  };

  const handleUploadPartnerLogo = async (partner: BenefitPartner, file: File) => {
    onSetBusy(true);
    onFeedback(null);
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const updated = await apiJson<BenefitPartner>(`/benefits/partners/${partner.id}/logo/`, {
        method: 'POST',
        body: fd,
      });
      setLogoModalPartner(updated);
      onFeedback({
        type: 'success',
        message: `Logótipo de "${updated.name}" publicado para os painéis, site e Portal.`,
      });
      await onReload();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao carregar logótipo.';
      onFeedback({ type: 'error', message: msg });
    } finally {
      onSetBusy(false);
    }
  };

  const handleRemovePartnerLogo = async (partner: BenefitPartner) => {
    onSetBusy(true);
    onFeedback(null);
    try {
      const updated = await apiJson<BenefitPartner>(`/benefits/partners/${partner.id}/logo/`, {
        method: 'DELETE',
      });
      setLogoModalPartner(updated);
      onFeedback({
        type: 'success',
        message: `Logótipo de "${updated.name}" removido.`,
      });
      await onReload();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao remover logótipo.';
      onFeedback({ type: 'error', message: msg });
    } finally {
      onSetBusy(false);
    }
  };

  const executeRotatePartnerKey = async (partner: BenefitPartner) => {
    onSetBusy(true);
    onFeedback(null);
    try {
      const res = await apiJson<{ api_key: string }>(
        `/benefits/partners/${partner.id}/rotate-api-key/`,
        { method: 'POST' }
      );
      setGeneratedApiKey({ partnerName: partner.name, apiKey: res.api_key });
      setRotateTargetPartner(null);
      onFeedback({
        type: 'success',
        message: `Nova API Key POS gerada para ${partner.name}. Copie-a agora (não voltará a ser exibida).`,
      });
      await onReload();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao gerar API Key.';
      onFeedback({ type: 'error', message: msg });
    } finally {
      onSetBusy(false);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerPartnerId) return;
    onSetBusy(true);
    onFeedback(null);
    try {
      await apiJson('/benefits/offers/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partner: offerPartnerId,
          title: offerTitle.trim(),
          promo_code: offerPromo.trim(),
          price_aoa: offerPrice || '0.00',
          requires_active_enrollment: true,
        }),
      });
      setOfferTitle('');
      setOfferPromo('');
      setOfferPrice('0.00');
      onFeedback({
        type: 'success',
        message: 'Oferta publicada no catálogo do Portal do Estudante.',
      });
      setOfferModalOpen(false);
      await onReload();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao publicar oferta.';
      onFeedback({ type: 'error', message: msg });
    } finally {
      onSetBusy(false);
    }
  };

  return (
    <Card padding="md" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-stone-900">
            Clube de Benefícios Angola &amp; Serviços Digitais
          </h2>
          <p className="text-xs text-stone-600">
            {isPlatformAdmin
              ? 'Gestão global de parceiros comerciais, serviços cloud académicos, logótipos e chaves POS.'
              : 'Catálogo nacional de vantagens e serviços ativos para estudantes e docentes no Portal.'}
          </p>
        </div>
        {isPlatformAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={busy}
              onClick={() => setPartnerModalOpen(true)}
              leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Novo Parceiro / Serviço
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || partners.length === 0}
              onClick={() => setOfferModalOpen(true)}
              leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Publicar Oferta
            </Button>
          </div>
        ) : (
          <StatusBadge tone="neutral">Gerido pela Administração EduLink</StatusBadge>
        )}
      </div>

      {isPlatformAdmin && generatedApiKey && (
        <AlertBanner
          tone="warning"
          title={`API Key POS · ${generatedApiKey.partnerName} (exibição única)`}
          onDismiss={() => setGeneratedApiKey(null)}
          dismissLabel="Fechar aviso da API Key"
          action={
            <CopyButton
              key={generatedApiKey.apiKey}
              value={generatedApiKey.apiKey}
              label="Copiar Key"
              copiedLabel="Copiada!"
              onCopyError={() =>
                onFeedback({
                  type: 'error',
                  message:
                    'Não foi possível copiar automaticamente. Selecione e copie a chave manualmente.',
                })
              }
            />
          }
        >
          <code className="font-mono bg-white px-2 py-1 rounded border border-amber-200 break-all inline-block text-xs">
            {generatedApiKey.apiKey}
          </code>
        </AlertBanner>
      )}

      <BenefitsPartnersTable
        partners={partners}
        offers={offers}
        isPlatformAdmin={isPlatformAdmin}
        busy={busy}
        fetching={fetching}
        onOpenLogoStudio={(partner) => setLogoModalPartner(partner)}
        onTriggerPosKeyAction={(partner) =>
          partner.has_api_key
            ? setRotateTargetPartner(partner)
            : executeRotatePartnerKey(partner)
        }
      />

      <Modal
        open={partnerModalOpen}
        onClose={() => !busy && setPartnerModalOpen(false)}
        title="Registar Parceiro ou Serviço Digital"
        description="Adicione um parceiro comercial do Clube ou serviço cloud académico com logótipo oficial."
        size="lg"
      >
        <BenefitPartnerForm
          partnerKind={partnerKind}
          serviceKey={serviceKey}
          partnerName={partnerName}
          partnerCategory={partnerCategory}
          partnerDiscount={partnerDiscount}
          logoFile={partnerLogoFile}
          busy={busy}
          onChangePartnerKind={setPartnerKind}
          onChangeServiceKey={setServiceKey}
          onChangeName={setPartnerName}
          onChangeCategory={setPartnerCategory}
          onChangeDiscount={setPartnerDiscount}
          onChangeLogoFile={setPartnerLogoFile}
          onValidationError={(message) => onFeedback({ type: 'error', message })}
          onSubmit={handleCreatePartner}
        />
      </Modal>

      <Modal
        open={offerModalOpen}
        onClose={() => !busy && setOfferModalOpen(false)}
        title="Publicar Oferta no Catálogo"
        description="Associe um benefício ou código promocional a um parceiro registado."
        size="md"
      >
        <BenefitOfferForm
          partners={partners}
          offerPartnerId={offerPartnerId}
          offerTitle={offerTitle}
          offerPrice={offerPrice}
          offerPromo={offerPromo}
          busy={busy}
          onChangePartnerId={setOfferPartnerId}
          onChangeTitle={setOfferTitle}
          onChangePrice={setOfferPrice}
          onChangePromo={setOfferPromo}
          onSubmit={handleCreateOffer}
        />
      </Modal>

      <Modal
        open={Boolean(logoModalPartner)}
        onClose={() => !busy && setLogoModalPartner(null)}
        title={logoModalPartner ? `Logótipo de ${logoModalPartner.name}` : 'Gerir Logótipo'}
        description="Envie uma imagem PNG, SVG, WebP ou JPEG (até 2 MB) e confira o contraste em três contextos reais."
        size="lg"
      >
        {logoModalPartner && (
          <LogoUploaderStudio
            allowSvg
            title=""
            currentLogoUrl={logoModalPartner.logo_url}
            serviceKey={logoModalPartner.service_key}
            brandName={logoModalPartner.name}
            fallbackMonogram={logoModalPartner.name.slice(0, 2).toUpperCase()}
            busy={busy}
            onUpload={(file) => handleUploadPartnerLogo(logoModalPartner, file)}
            onRemove={
              logoModalPartner.logo_url
                ? () => handleRemovePartnerLogo(logoModalPartner)
                : undefined
            }
            onValidationError={(message) => onFeedback({ type: 'error', message })}
          />
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(rotateTargetPartner)}
        onClose={() => setRotateTargetPartner(null)}
        onConfirm={() => {
          if (rotateTargetPartner) executeRotatePartnerKey(rotateTargetPartner);
        }}
        destructive
        loading={busy}
        title="Rodar API Key POS do parceiro?"
        description={
          rotateTargetPartner
            ? `A chave atual de "${rotateTargetPartner.name}" será revogada imediatamente e os terminais POS terão de usar a nova chave.`
            : ''
        }
        confirmLabel="Gerar Nova API Key"
      />
    </Card>
  );
}
