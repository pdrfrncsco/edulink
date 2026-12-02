'use client';

import React from 'react';
import { RefreshCw } from 'lucide-react';
import {
  Button,
  Card,
  DataTable,
  StatusBadge,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/ui';
import { formatDateTimeAO } from '@/lib/formatters';
import type { AuditLogItem } from '../types';

interface OpsAuditLogPanelProps {
  logs: AuditLogItem[];
  pagination?: DataTablePagination;
  loading?: boolean;
  onRefresh: () => void;
}

/** Immutable audit trail for document reviews, flags, school toggles, RBAC, and billing approvals. */
export default function OpsAuditLogPanel({
  logs,
  pagination,
  loading = false,
  onRefresh,
}: OpsAuditLogPanelProps) {
  const columns: DataTableColumn<AuditLogItem>[] = [
    {
      key: 'action',
      header: 'Ação',
      isRowHeader: true,
      render: (log) => (
        <StatusBadge tone="brand" dot>
          {log.action}
        </StatusBadge>
      ),
    },
    {
      key: 'summary',
      header: 'Descrição',
      render: (log) => (
        <div className="space-y-0.5">
          <span className="text-xs font-medium text-stone-900 block">{log.summary}</span>
          {log.school_name && (
            <span className="text-[11px] text-stone-500 block">{log.school_name}</span>
          )}
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Operador',
      cellClassName: 'text-xs text-stone-600',
      render: (log) =>
        log.actor_email ? <span className="font-mono">{log.actor_email}</span> : 'Sistema',
    },
    {
      key: 'date',
      header: 'Data',
      cellClassName: 'tabular-nums text-xs text-stone-500 whitespace-nowrap',
      render: (log) => formatDateTimeAO(log.created_at),
    },
  ];

  return (
    <Card padding="md" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-stone-900">
            5. Trilho de Auditoria Operacional
          </h2>
          <p className="text-xs text-stone-600">
            Registo automático de aprovações documentais, alterações de pipeline, RBAC e pagamentos.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onRefresh}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Atualizar Auditoria
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={logs}
        getRowKey={(l) => l.id}
        caption="Registos de auditoria da plataforma"
        pagination={pagination}
        loading={loading}
        emptyTitle="Ainda sem eventos registados"
        emptyDescription="Ações administrativas executadas no /ops serão registadas aqui."
      />
    </Card>
  );
}
