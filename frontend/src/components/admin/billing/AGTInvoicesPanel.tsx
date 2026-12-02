'use client';

import React, { useEffect, useState } from 'react';
import { FileCode2, FileJson, Printer } from 'lucide-react';
import {
  Button,
  Card,
  DataTable,
  FormField,
  Input,
  Select,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/ui';
import { authFetch, openProtectedHtml } from '@/lib/auth';
import { downloadTextBlob } from '@/lib/downloads';
import { formatAOA } from '@/lib/formatters';
import { apiJson, type AGTInvoice, type FeedbackState, type School } from '../types';

interface AGTInvoicesPanelProps {
  invoices: AGTInvoice[];
  schools?: School[];
  selectedSchoolId?: string;
  pagination?: DataTablePagination;
  isPlatformAdmin: boolean;
  busy: boolean;
  fetching?: boolean;
  onSetBusy: (busy: boolean) => void;
  onFeedback: (fb: FeedbackState | null) => void;
}

/** Electronic AGT invoices ledger and Platform-Admin-only SAF-T (AO) export controls. */
export default function AGTInvoicesPanel({
  invoices,
  schools = [],
  selectedSchoolId = '',
  pagination,
  isPlatformAdmin,
  busy,
  fetching = false,
  onSetBusy,
  onFeedback,
}: AGTInvoicesPanelProps) {
  const [saftSchoolId, setSaftSchoolId] = useState(selectedSchoolId);
  const [saftStartDate, setSaftStartDate] = useState('');
  const [saftEndDate, setSaftEndDate] = useState('');

  useEffect(() => {
    setSaftSchoolId(selectedSchoolId);
  }, [selectedSchoolId]);

  const handleDownloadSaft = async (format: 'xml' | 'json') => {
    if (saftStartDate && saftEndDate && saftStartDate > saftEndDate) {
      onFeedback({
        type: 'error',
        message: 'A data final do período SAF-T não pode ser anterior à data inicial.',
      });
      return;
    }

    onSetBusy(true);
    onFeedback(null);
    try {
      const params = new URLSearchParams({ export_format: format });
      if (saftSchoolId) params.set('school', saftSchoolId);
      if (saftStartDate) params.set('start_date', saftStartDate);
      if (saftEndDate) params.set('end_date', saftEndDate);

      const dateSlug = new Date().toISOString().slice(0, 10);
      const periodTag =
        saftStartDate || saftEndDate
          ? `${saftStartDate || 'inicio'}-a-${saftEndDate || dateSlug}`
          : dateSlug;

      if (format === 'xml') {
        const res = await authFetch(`/billing/invoices/saft-export/?${params.toString()}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.detail || 'Erro ao gerar ficheiro SAF-T (AO) XML.');
        }
        const xmlText = await res.text();
        downloadTextBlob(xmlText, `saft-ao-edulink-${periodTag}.xml`, 'application/xml;charset=utf-8');
        onFeedback({
          type: 'success',
          message: 'Ficheiro oficial SAF-T (AO) XML exportado com sucesso.',
        });
      } else {
        const saft = await apiJson<Record<string, any>>(
          `/billing/invoices/saft-export/?${params.toString()}`
        );
        downloadTextBlob(
          JSON.stringify(saft, null, 2),
          `saft-ao-edulink-${periodTag}.json`,
          'application/json'
        );
        onFeedback({
          type: 'success',
          message: `Resumo SAF-T (AO) JSON exportado com ${saft.NumberOfEntries} fatura(s).`,
        });
      }
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      onSetBusy(false);
    }
  };

  const columns: DataTableColumn<AGTInvoice>[] = [
    {
      key: 'invoice_number',
      header: 'N.º Fatura',
      isRowHeader: true,
      cellClassName: 'font-mono text-xs',
      render: (inv) => inv.invoice_number,
    },
    {
      key: 'customer',
      header: 'Adquirente',
      render: (inv) => `${inv.customer_name} (NIF ${inv.customer_nif})`,
    },
    {
      key: 'total',
      header: 'Base + IVA (14%)',
      render: (inv) => (
        <div>
          <span className="tabular-nums font-semibold text-stone-900">{formatAOA(inv.total_aoa)}</span>{' '}
          <span className="text-[11px] text-stone-500 tabular-nums">(IVA {formatAOA(inv.iva_amount_aoa)})</span>
        </div>
      ),
    },
    {
      key: 'hash',
      header: 'Controlo Hash',
      cellClassName: 'font-mono text-xs',
      render: (inv) => inv.hash_control,
    },
    {
      key: 'document',
      header: 'Documento',
      render: (inv) => (
        <Button
          type="button"
          size="sm"
          leftIcon={<Printer className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() =>
            openProtectedHtml(`/billing/invoices/${inv.id}/html/`).catch((err) =>
              onFeedback({ type: 'error', message: err.message })
            )
          }
        >
          Imprimir Fatura AGT
        </Button>
      ),
    },
  ];

  return (
    <Card padding="md" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-stone-900">
            Faturação Eletrónica AGT &amp; SAF-T (AO)
          </h2>
          <p className="text-xs text-stone-600">
            Série sequencial anual FT EL2026/2027 com IVA (14%), encadeamento SHA-256 e QR Code
            fiscal conforme o mandato AGT.
          </p>
        </div>
        {isPlatformAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-11"
              disabled={busy}
              leftIcon={<FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => handleDownloadSaft('xml')}
            >
              Exportar SAF-T (AO) XML
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              disabled={busy}
              leftIcon={<FileJson className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => handleDownloadSaft('json')}
            >
              Resumo JSON
            </Button>
          </div>
        )}
      </div>

      {isPlatformAdmin && (
        <search className="rounded-xl border border-stone-200 bg-stone-50 p-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <FormField id="saft-filter-school" label="Escola (SAF-T AO)">
              {({ id, describedBy }) => (
                <Select
                  id={id}
                  aria-describedby={describedBy}
                  value={saftSchoolId}
                  onChange={(e) => setSaftSchoolId(e.target.value)}
                >
                  <option value="">Todas as escolas</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField id="saft-filter-start" label="Data Inicial">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  type="date"
                  aria-describedby={describedBy}
                  value={saftStartDate}
                  onChange={(e) => setSaftStartDate(e.target.value)}
                />
              )}
            </FormField>
            <FormField id="saft-filter-end" label="Data Final">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  type="date"
                  aria-describedby={describedBy}
                  value={saftEndDate}
                  onChange={(e) => setSaftEndDate(e.target.value)}
                />
              )}
            </FormField>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11"
              disabled={!saftSchoolId && !saftStartDate && !saftEndDate}
              onClick={() => {
                setSaftSchoolId('');
                setSaftStartDate('');
                setSaftEndDate('');
              }}
            >
              Limpar Filtros SAF-T
            </Button>
          </div>
        </search>
      )}

      <DataTable
        columns={columns}
        data={invoices}
        getRowKey={(inv) => inv.id}
        caption="Faturas Eletrónicas AGT emitidas"
        pagination={pagination}
        loading={fetching}
        emptyTitle="Nenhuma fatura AGT emitida ainda"
        emptyDescription="As faturas são emitidas automaticamente após a confirmação dos pagamentos em Kwanzas."
      />
    </Card>
  );
}
