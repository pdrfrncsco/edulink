'use client';

import React, { useState } from 'react';
import { Card, LogoUploaderStudio } from '@/components/ui';
import { authFetch } from '@/lib/auth';
import type { FeedbackState, School } from '../types';

interface SchoolLogoCardProps {
  school: School;
  onFeedback: (fb: FeedbackState | null) => void;
  onSchoolUpdated: () => void | Promise<void>;
}

/** Direct raster emblem upload/removal card backed by `LogoUploaderStudio`. */
export default function SchoolLogoCard({
  school,
  onFeedback,
  onSchoolUpdated,
}: SchoolLogoCardProps) {
  const [busy, setBusy] = useState(false);

  const initials =
    school.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] || '')
      .join('')
      .toUpperCase() || 'ED';

  const handleUploadLogo = async (file: File) => {
    setBusy(true);
    onFeedback(null);
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await authFetch(`/tenants/${school.id}/logo/`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Não foi possível carregar o logótipo.');
      onFeedback({
        type: 'success',
        message: `Logótipo de ${school.name} atualizado no site oficial e no Cartão Digital.`,
      });
      await onSchoolUpdated();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao enviar logótipo.';
      onFeedback({ type: 'error', message: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveLogo = async () => {
    setBusy(true);
    onFeedback(null);
    try {
      const res = await authFetch(`/tenants/${school.id}/logo/`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Não foi possível remover o logótipo.');
      onFeedback({ type: 'success', message: 'Logótipo institucional removido.' });
      await onSchoolUpdated();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao remover logótipo.';
      onFeedback({ type: 'error', message: msg });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card padding="md" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-stone-900">
            Logótipo Oficial da Instituição
          </h3>
          <p className="text-xs text-stone-600">
            Aplicado no cabeçalho do site escolar e no Cartão Digital QR dos estudantes e docentes.
          </p>
        </div>
        {school.primary_color && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-stone-200/90 bg-stone-50 px-2.5 py-1 text-xs text-stone-700">
            <span
              className="h-3.5 w-3.5 rounded-full border border-black/15 shrink-0"
              style={{ backgroundColor: school.primary_color }}
              aria-hidden="true"
            />
            <span>Cor institucional</span>
          </div>
        )}
      </div>

      <LogoUploaderStudio
        title=""
        currentLogoUrl={school.logo_url}
        fallbackMonogram={initials}
        fallbackColor={school.primary_color || '#0F766E'}
        brandName={school.name}
        allowSvg={false}
        maxSizeMb={2}
        busy={busy}
        onUpload={handleUploadLogo}
        onRemove={school.logo_url ? handleRemoveLogo : undefined}
        onValidationError={(message) => onFeedback({ type: 'error', message })}
      />
    </Card>
  );
}
