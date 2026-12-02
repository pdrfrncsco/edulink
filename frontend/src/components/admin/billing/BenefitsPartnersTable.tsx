'use client';

import React from 'react';
import { ImagePlus, KeyRound } from 'lucide-react';
import { Button, DataTable, ServiceBrandMark, StatusBadge, type DataTableColumn } from '@/components/ui';
import { formatAOA } from '@/lib/formatters';
import type { BenefitOffer, BenefitPartner } from '../types';

interface BenefitsPartnersTableProps {
  partners: BenefitPartner[];
  offers: BenefitOffer[];
  isPlatformAdmin: boolean;
  busy: boolean;
  fetching?: boolean;
  onTriggerPosKeyAction: (partner: BenefitPartner) => void;
  onOpenLogoStudio: (partner: BenefitPartner) => void;
}

/** Displays active Benefits Club partners/digital services, their logos, offers, and admin controls. */
export default function BenefitsPartnersTable({
  partners,
  offers,
  isPlatformAdmin,
  busy,
  fetching = false,
  onTriggerPosKeyAction,
  onOpenLogoStudio,
}: BenefitsPartnersTableProps) {
  const columns: DataTableColumn<BenefitPartner>[] = [
    {
      key: 'name',
      header: 'Parceiro / Serviço',
      isRowHeader: true,
      render: (partner) => {
        const isDigital = partner.partner_kind === 'DIGITAL_SERVICE';
        return (
          <div className="flex items-center gap-3 min-w-[200px]">
            <ServiceBrandMark
              name={partner.name}
              logoUrl={partner.logo_url}
              serviceKey={partner.service_key}
              size="sm"
            />
            <div className="min-w-0">
              <p className="font-semibold text-stone-900 truncate">{partner.name}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <StatusBadge tone={isDigital ? 'info' : 'neutral'}>
                  {isDigital ? 'Serviço Digital' : 'Parceiro Comercial'}
                </StatusBadge>
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'discount',
      header: 'Vantagem',
      render: (partner) => partner.discount_label,
    },
    {
      key: 'offers',
      header: 'Ofertas Ativas',
      render: (partner) => {
        const partnerOffers = offers.filter((o) => o.partner === partner.id);
        return partnerOffers.length > 0
          ? partnerOffers
              .map(
                (o) =>
                  `${o.title} (${
                    Number.parseFloat(o.price_aoa) > 0 ? formatAOA(o.price_aoa) : 'QR Grátis'
                  })`
              )
              .join(', ')
          : 'Sem ofertas';
      },
    },
    ...(isPlatformAdmin
      ? [
          {
            key: 'actions',
            header: 'Gestão & POS',
            render: (partner: BenefitPartner) => (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  leftIcon={<ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => onOpenLogoStudio(partner)}
                >
                  {partner.logo_url ? 'Logótipo' : 'Carregar Logótipo'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  leftIcon={<KeyRound className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => onTriggerPosKeyAction(partner)}
                >
                  {partner.has_api_key ? 'Rodar API Key POS' : 'Gerar API Key POS'}
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <DataTable
      columns={columns}
      data={partners}
      getRowKey={(partner) => partner.id}
      caption="Parceiros comerciais e serviços digitais do Clube de Benefícios"
      loading={fetching}
      emptyTitle="Nenhum parceiro configurado"
      emptyDescription="Os parceiros locais e serviços digitais serão listados aqui assim que estiverem ativos."
    />
  );
}
