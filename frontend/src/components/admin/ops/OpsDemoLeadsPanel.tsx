'use client';

import React from 'react';
import { RefreshCw } from 'lucide-react';
import {
  Button,
  Card,
  DataTable,
  Select,
  StatusBadge,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/ui';
import type { DemoLeadItem, DemoLeadStatus } from '../types';

const LEAD_STATUS_META: Record<
  DemoLeadStatus,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'success' }
> = {
  NEW: { label: 'Novo Pedido', tone: 'info' },
  CONTACTED: { label: 'Contactado', tone: 'warning' },
  DEMO_SCHEDULED: { label: 'Demo Agendada', tone: 'warning' },
  CONVERTED: { label: 'Convertida', tone: 'success' },
  ARCHIVED: { label: 'Arquivado', tone: 'neutral' },
};

interface OpsDemoLeadsPanelProps {
  leads: DemoLeadItem[];
  pagination?: DataTablePagination;
  busyId: string | null;
  loading?: boolean;
  onRefresh: () => void;
  onUpdateStatus: (lead: DemoLeadItem, status: DemoLeadStatus) => Promise<void>;
}

/** Commercial pipeline table showing demo requests captured from the landing page. */
export default function OpsDemoLeadsPanel({
  leads,
  pagination,
  busyId,
  loading = false,
  onRefresh,
  onUpdateStatus,
}: OpsDemoLeadsPanelProps) {
  const columns: DataTableColumn<DemoLeadItem>[] = [
    {
      key: 'school',
      header: 'Instituição & Responsável',
      isRowHeader: true,
      render: (lead) => (
        <div>
          <span className="font-semibold text-stone-900 block">{lead.school_name}</span>
          <span className="text-[11px] text-stone-500">
            {lead.director_name} · {lead.province}
          </span>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contacto',
      render: (lead) => (
        <div className="space-y-0.5 text-xs">
          <a
            href={`https://wa.me/${lead.phone.replace(/\D/g, '')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono font-semibold text-teal-800 hover:underline block"
          >
            {lead.phone}
          </a>
          {lead.email && <span className="text-[11px] text-stone-500 block">{lead.email}</span>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (lead) => {
        const meta = LEAD_STATUS_META[lead.status] || LEAD_STATUS_META.NEW;
        return (
          <StatusBadge tone={meta.tone} dot>
            {meta.label}
          </StatusBadge>
        );
      },
    },
    {
      key: 'update',
      header: 'Ação Comercial',
      render: (lead) => (
        <Select
          aria-label={`Estado comercial de ${lead.school_name}`}
          value={lead.status}
          disabled={busyId === lead.id}
          onChange={(e) => onUpdateStatus(lead, e.target.value as DemoLeadStatus)}
          className="text-xs min-h-[36px] py-1 min-w-[165px]"
        >
          <option value="NEW">Novo Pedido</option>
          <option value="CONTACTED">Contactado</option>
          <option value="DEMO_SCHEDULED">Demo Agendada</option>
          <option value="CONVERTED">Convertida</option>
          <option value="ARCHIVED">Arquivado</option>
        </Select>
      ),
    },
  ];

  return (
    <Card padding="md" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-stone-900">
            4. Pedidos de Demonstração (Landing EduLink)
          </h2>
          <p className="text-xs text-stone-600">
            Escolas que solicitaram demonstração comercial em edulink.ao aguardando contacto.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onRefresh}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Atualizar Leads
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={leads}
        getRowKey={(l) => l.id}
        caption="Pedidos comerciais de demonstração EduLink"
        pagination={pagination}
        loading={loading}
        emptyTitle="Nenhum pedido de demonstração registado"
        emptyDescription="Os pedidos submetidos na landing page surgirão aqui automaticamente."
      />
    </Card>
  );
}
