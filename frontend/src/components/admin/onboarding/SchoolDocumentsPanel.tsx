'use client';

import React, { useEffect, useState } from 'react';
import { ExternalLink, Upload } from 'lucide-react';
import { Card, StatusBadge, type StatusTone } from '@/components/ui';
import { authFetch, openProtectedDocument } from '@/lib/auth';
import type { FeedbackState, OnboardingDocumentItem, School } from '../types';
import { REQUIRED_DOCS, type DocKey } from './types';

interface SchoolDocumentsPanelProps {
  school: School;
  onFeedback: (fb: FeedbackState | null) => void;
  onDocumentsUpdated: () => void | Promise<void>;
}

const DOC_STATUS_TONE: Record<OnboardingDocumentItem['status'], StatusTone> = {
  APPROVED: 'success',
  REJECTED: 'error',
  PENDING: 'warning',
};

/** Displays legal onboarding dossier status, review notes, and authenticated re-upload for school secretariats. */
export default function SchoolDocumentsPanel({
  school,
  onFeedback,
  onDocumentsUpdated,
}: SchoolDocumentsPanelProps) {
  const [documents, setDocuments] = useState<OnboardingDocumentItem[]>(
    school.onboarding_documents || []
  );
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  useEffect(() => {
    setDocuments(school.onboarding_documents || []);
  }, [school.id, school.onboarding_documents]);

  const reloadDocuments = async () => {
    try {
      const res = await authFetch(`/tenants/${school.id}/documents/`);
      if (res.ok) {
        const list = (await res.json()) as OnboardingDocumentItem[];
        setDocuments(Array.isArray(list) ? list : []);
      }
    } catch {
      // Preserves existing list if transient network issue occurs.
    }
  };

  const handleUpload = async (docType: DocKey, file: File | null) => {
    if (!file) return;
    setUploadingKey(docType);
    onFeedback(null);
    try {
      const fd = new FormData();
      fd.append('doc_type', docType);
      fd.append('file', file);
      const res = await authFetch(`/tenants/${school.id}/documents/`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'Falha ao enviar documento.');
      }
      await reloadDocuments();
      await onDocumentsUpdated();
      onFeedback({
        type: 'success',
        message: `Documento "${data.doc_type_label || docType}" enviado para validação da equipa EduLink.`,
      });
    } catch (err: unknown) {
      onFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erro ao enviar comprovativo.',
      });
    } finally {
      setUploadingKey(null);
    }
  };

  const handleOpen = (doc: OnboardingDocumentItem) => {
    const target = doc.download_path || doc.file;
    if (!target) return;
    openProtectedDocument(target).catch((err) => {
      onFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erro ao abrir documento.',
      });
    });
  };

  return (
    <Card padding="md" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-stone-900">
            Dossiê Documental de Acreditação (DNS.AO / Google / Microsoft / APD)
          </h2>
          <p className="text-xs text-stone-500">
            Consulte o estado de cada comprovativo, leia observações operacionais e reenvie
            documentos rejeitados ou em falta.
          </p>
        </div>
        <StatusBadge tone="neutral">
          {documents.filter((d) => d.status === 'APPROVED').length} / {REQUIRED_DOCS.length}{' '}
          validado(s)
        </StatusBadge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {REQUIRED_DOCS.map((spec) => {
          const uploaded = documents.find((d) => d.doc_type === spec.key);
          const isBusy = uploadingKey === spec.key;
          const inputId = `overview-doc-upload-${spec.key}`;

          return (
            <div
              key={spec.key}
              className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2.5 flex flex-col justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900">{spec.label}</p>
                    <p className="text-[11px] text-stone-500">{spec.helper}</p>
                  </div>
                  <StatusBadge tone={uploaded ? DOC_STATUS_TONE[uploaded.status] : 'neutral'} dot>
                    {uploaded ? uploaded.status_label : 'Em falta'}
                  </StatusBadge>
                </div>

                {uploaded?.review_notes && (
                  <p className="text-[11px] rounded-lg bg-white border border-stone-200 px-2.5 py-1.5 text-stone-700">
                    <strong>Nota EduLink:</strong> {uploaded.review_notes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-200/70">
                {uploaded ? (
                  <button
                    type="button"
                    onClick={() => handleOpen(uploaded)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline"
                  >
                    <span>Ver ficheiro{uploaded.file_name ? ` (${uploaded.file_name})` : ''}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : (
                  <span className="text-[11px] text-stone-500">PDF, PNG ou JPG (máx. 10 MB)</span>
                )}

                <label
                  htmlFor={inputId}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                  <span>
                    {isBusy
                      ? 'A enviar...'
                      : uploaded
                      ? uploaded.status === 'REJECTED'
                        ? 'Reenviar'
                        : 'Substituir'
                      : 'Enviar'}
                  </span>
                  <input
                    id={inputId}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    disabled={isBusy}
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      e.target.value = '';
                      handleUpload(spec.key, file);
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
