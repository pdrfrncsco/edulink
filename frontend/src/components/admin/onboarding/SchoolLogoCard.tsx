'use client';

import React, { useRef, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { authFetch } from '@/lib/auth';
import { getContrastTextColor } from '@/lib/formatters';
import type { FeedbackState, School } from '../types';

interface SchoolLogoCardProps {
  school: School;
  onFeedback: (fb: FeedbackState | null) => void;
  onSchoolUpdated: () => void | Promise<void>;
}

/** Direct raster emblem upload/removal card updating `School.logo_url` without external URLs. */
export default function SchoolLogoCard({
  school,
  onFeedback,
  onSchoolUpdated,
}: SchoolLogoCardProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message || 'Falha ao enviar logótipo.' });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    setBusy(true);
    onFeedback(null);
    try {
      const res = await authFetch(`/tenants/${school.id}/logo/`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Não foi possível remover o logótipo.');
      onFeedback({ type: 'success', message: 'Logótipo removido.' });
      await onSchoolUpdated();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const brandColor = school.primary_color || '#0D9488';

  return (
    <Card padding="md" className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        {school.logo_url ? (
          <img
            src={school.logo_url}
            alt={`Emblema de ${school.name}`}
            className="w-12 h-12 rounded-xl border border-stone-200 bg-white object-contain p-1 shrink-0"
          />
        ) : (
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center font-bold text-sm shrink-0"
            style={{ backgroundColor: brandColor, color: getContrastTextColor(brandColor) }}
          >
            {school.name.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-stone-900">Identidade Visual &amp; Logótipo</h3>
          <p className="text-xs text-stone-500">
            Envie o emblema oficial em PNG, JPG ou WebP (máx. 2 MB) para o site escolar e Cartão QR.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <input
          ref={fileRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
          onChange={handleFilePick}
          className="hidden"
          aria-label="Selecionar ficheiro de logótipo"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          loading={busy}
          onClick={() => fileRef.current?.click()}
          leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          {school.logo_url ? 'Substituir Logótipo' : 'Carregar Logótipo'}
        </Button>
        {school.logo_url && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={handleRemoveLogo}
            leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Remover
          </Button>
        )}
      </div>
    </Card>
  );
}
