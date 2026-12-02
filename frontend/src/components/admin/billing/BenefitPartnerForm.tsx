'use client';

import React from 'react';
import { Button, FormField, Input, LogoUploaderStudio, Select } from '@/components/ui';
import type { BenefitPartner } from '../types';

interface BenefitPartnerFormProps {
  partnerKind: 'PARTNER' | 'DIGITAL_SERVICE';
  serviceKey: string;
  partnerName: string;
  partnerCategory: BenefitPartner['category'];
  partnerDiscount: string;
  logoFile: File | null;
  busy: boolean;
  onChangePartnerKind: (kind: 'PARTNER' | 'DIGITAL_SERVICE') => void;
  onChangeServiceKey: (serviceKey: string) => void;
  onChangeName: (name: string) => void;
  onChangeCategory: (category: BenefitPartner['category']) => void;
  onChangeDiscount: (discount: string) => void;
  onChangeLogoFile: (file: File | null) => void;
  onValidationError?: (message: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

const SERVICE_KEY_PRESETS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Outro serviço digital' },
  { value: 'google_workspace', label: 'Google Workspace for Education' },
  { value: 'microsoft_365', label: 'Microsoft 365 Education' },
  { value: 'canva_education', label: 'Canva Educação / Campus' },
  { value: 'github_education', label: 'GitHub Student Developer Pack' },
];

/** Platform-admin form to register a commercial partner or digital service with an optional logo. */
export default function BenefitPartnerForm({
  partnerKind,
  serviceKey,
  partnerName,
  partnerCategory,
  partnerDiscount,
  logoFile,
  busy,
  onChangePartnerKind,
  onChangeServiceKey,
  onChangeName,
  onChangeCategory,
  onChangeDiscount,
  onChangeLogoFile,
  onValidationError,
  onSubmit,
}: BenefitPartnerFormProps) {
  const isDigitalService = partnerKind === 'DIGITAL_SERVICE';
  const monogram =
    (partnerName || (isDigitalService ? 'SD' : 'PC'))
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] || '')
      .join('')
      .toUpperCase() || 'ED';

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 bg-stone-50 p-4 rounded-xl border border-stone-200/90"
    >
      <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-700">
        {isDigitalService ? 'Novo Serviço Digital Académico' : 'Novo Parceiro Comercial'}
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <FormField id="partner-kind" label="Tipo de Registo">
          {({ id, describedBy, invalid }) => (
            <Select
              id={id}
              invalid={invalid}
              aria-describedby={describedBy}
              value={partnerKind}
              onChange={(e) => {
                const nextKind = e.target.value as 'PARTNER' | 'DIGITAL_SERVICE';
                onChangePartnerKind(nextKind);
                if (nextKind === 'DIGITAL_SERVICE') {
                  onChangeCategory('SOFTWARE');
                }
              }}
            >
              <option value="PARTNER">Parceiro Comercial (Clube)</option>
              <option value="DIGITAL_SERVICE">Serviço Digital (Cloud &amp; Benefícios)</option>
            </Select>
          )}
        </FormField>

        {isDigitalService && (
          <FormField id="partner-service-key" label="Chave da Integração">
            {({ id, describedBy, invalid }) => (
              <Select
                id={id}
                invalid={invalid}
                aria-describedby={describedBy}
                value={serviceKey}
                onChange={(e) => {
                  const nextKey = e.target.value;
                  onChangeServiceKey(nextKey);
                  const preset = SERVICE_KEY_PRESETS.find((item) => item.value === nextKey);
                  if (preset && preset.value && !partnerName.trim()) {
                    onChangeName(preset.label);
                  }
                }}
              >
                {SERVICE_KEY_PRESETS.map((item) => (
                  <option key={item.value || 'custom'} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        )}
      </div>

      <FormField
        id="partner-name"
        label={isDigitalService ? 'Nome do Serviço Digital' : 'Nome do Parceiro'}
        required
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            required
            invalid={invalid}
            aria-describedby={describedBy}
            value={partnerName}
            onChange={(e) => onChangeName(e.target.value)}
            placeholder={isDigitalService ? 'Ex.: Canva Educação' : 'Ex.: Unitel Educação'}
          />
        )}
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <FormField id="partner-category" label="Categoria">
          {({ id, describedBy, invalid }) => (
            <Select
              id={id}
              invalid={invalid}
              aria-describedby={describedBy}
              value={partnerCategory}
              onChange={(e) => onChangeCategory(e.target.value as BenefitPartner['category'])}
            >
              <option value="TELECOM">Telecom &amp; Dados</option>
              <option value="BOOKSTORE">Livrarias</option>
              <option value="SOFTWARE">Software &amp; Formação</option>
              <option value="BANKING">Banca</option>
              <option value="TRANSPORT_CULTURE">Transportes &amp; Cultura</option>
            </Select>
          )}
        </FormField>

        <FormField id="partner-discount" label="Destaque" required>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              required
              invalid={invalid}
              aria-describedby={describedBy}
              value={partnerDiscount}
              onChange={(e) => onChangeDiscount(e.target.value)}
              placeholder={isDigitalService ? 'Ex.: Gratuito para K-12 MED' : 'Ex.: 50% Bónus Dados'}
            />
          )}
        </FormField>
      </div>

      <LogoUploaderStudio
        compact
        allowSvg
        title="Logótipo Oficial (Opcional)"
        description="Aparece na landing institucional, site escolar e Clube de Benefícios no Portal PWA."
        selectedFile={logoFile}
        serviceKey={isDigitalService ? serviceKey : null}
        brandName={partnerName || (isDigitalService ? 'Serviço Digital' : 'Parceiro Comercial')}
        fallbackMonogram={monogram}
        busy={busy}
        onFileSelect={onChangeLogoFile}
        onValidationError={onValidationError}
      />

      <Button type="submit" disabled={busy} className="min-h-[44px]">
        {isDigitalService ? 'Registar Serviço Digital' : 'Registar Parceiro'}
      </Button>
    </form>
  );
}
