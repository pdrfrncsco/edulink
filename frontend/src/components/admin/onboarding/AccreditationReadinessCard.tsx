'use client';

import React from 'react';
import { Card, StatusBadge } from '@/components/ui';
import type { AccreditationProviderCheck, AccreditationReadiness } from '../types';

interface AccreditationReadinessCardProps {
  readiness?: AccreditationReadiness;
  schoolName: string;
}

const PROVIDER_ENTRIES: {
  key: keyof AccreditationReadiness['providers'];
  label: string;
}[] = [
  { key: 'domain_and_docs', label: 'Domínio .edu.ao & Documentos' },
  { key: 'google_workspace', label: 'Google Workspace for Education' },
  { key: 'microsoft_365', label: 'Microsoft 365 (A1 Académico)' },
  { key: 'canva_education', label: 'Canva para Educação' },
];

/** Visual pre-submission checklist preventing invalid `.edulink.ao` submissions to global providers. */
export default function AccreditationReadinessCard({
  readiness,
  schoolName,
}: AccreditationReadinessCardProps) {
  if (!readiness) return null;

  return (
    <Card padding="md" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-heading text-sm font-bold tracking-tight text-stone-900">
            Verificação Prévia de Acreditação: {schoolName}
          </h3>
          <p className="text-xs text-stone-500">
            Validação automática antes da submissão ao DNS.AO, Google, Microsoft e Canva.
          </p>
        </div>
        {readiness.is_demo_only && (
          <StatusBadge tone="warning" dot>
            Modo Demonstração (não submeter)
          </StatusBadge>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {PROVIDER_ENTRIES.map(({ key, label }) => {
          const item: AccreditationProviderCheck = readiness.providers[key];
          const tone =
            key === 'canva_education' && item.eligible_free === false
              ? 'neutral'
              : item.ready
              ? 'success'
              : 'warning';
          const badgeText =
            key === 'canva_education' && item.eligible_free === false
              ? 'MESCTI (Pago)'
              : item.ready
              ? 'Pronto a Submeter'
              : 'Pendências';

          return (
            <div
              key={key}
              className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-900">{label}</span>
                <StatusBadge tone={tone} dot>
                  {badgeText}
                </StatusBadge>
              </div>
              <p className="text-xs text-stone-600">{item.summary}</p>
              {item.missing.length > 0 && (
                <ul className="space-y-1 text-[11px] text-stone-600 list-disc pl-4">
                  {item.missing.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
