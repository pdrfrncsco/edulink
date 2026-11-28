'use client';

import React, { useEffect, useState } from 'react';
import { Button, Input } from '@/components/ui';
import { buildWhatsAppHref } from '@/lib/formatters';
import type { ParentalConsent } from '../types';

interface ConsentRowActionsProps {
  consent: ParentalConsent;
  loading: boolean;
  isPromptOpen: boolean;
  guardianEmailInput: string;
  onOpenHtml: (consent: ParentalConsent) => void;
  onSendEmail: (consentId: string, overrideEmail?: string) => void;
  onToggleEmailPrompt: (consentId: string) => void;
  onChangeEmailInput: (value: string) => void;
  onRequestRevoke: (consent: ParentalConsent) => void;
}

/** Row-level HTML preview, email/WhatsApp dispatch, and revocation controls for parental consents. */
export default function ConsentRowActions({
  consent,
  loading,
  isPromptOpen,
  guardianEmailInput,
  onOpenHtml,
  onSendEmail,
  onToggleEmailPrompt,
  onChangeEmailInput,
  onRequestRevoke,
}: ConsentRowActionsProps) {
  const [origin, setOrigin] = useState('https://edulink.ao');

  useEffect(() => {
    if (typeof window !== 'undefined') setOrigin(window.location.origin);
  }, []);

  const consentUrl = `${origin}/consent?token=${encodeURIComponent(consent.consent_token)}`;
  const waMsg = `Exmo(a). Encarregado(a), a escola ${consent.school_name} solicita a assinatura digital do Termo de Consentimento Parental (APD) para ${consent.student_name}: ${consentUrl}`;
  const whatsappHref =
    buildWhatsAppHref(consent.guardian_phone || consent.student_phone, waMsg) ||
    `https://wa.me/?text=${encodeURIComponent(waMsg)}`;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        <Button type="button" variant="outline" size="sm" onClick={() => onOpenHtml(consent)}>
          HTML
        </Button>
        {consent.status === 'PENDING' && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() =>
                consent.guardian_email
                  ? onSendEmail(consent.id)
                  : onToggleEmailPrompt(consent.id)
              }
            >
              Enviar E-mail
            </Button>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
            >
              WhatsApp
            </a>
          </>
        )}
        {consent.status !== 'REVOKED' && (
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => onRequestRevoke(consent)}
          >
            Revogar
          </Button>
        )}
      </div>

      {isPromptOpen && (
        <div className="flex flex-wrap gap-1.5 items-center pt-1">
          <label htmlFor={`guardian-email-${consent.id}`} className="sr-only">
            E-mail do Encarregado
          </label>
          <Input
            id={`guardian-email-${consent.id}`}
            type="email"
            placeholder="encarregado@email.ao"
            value={guardianEmailInput}
            onChange={(e) => onChangeEmailInput(e.target.value)}
            className="w-auto min-w-[180px] py-1 text-xs"
          />
          <Button
            type="button"
            size="sm"
            disabled={loading || !guardianEmailInput.trim()}
            onClick={() => onSendEmail(consent.id, guardianEmailInput)}
          >
            Enviar
          </Button>
        </div>
      )}
    </div>
  );
}
