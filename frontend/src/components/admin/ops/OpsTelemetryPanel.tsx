'use client';

import React from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { Button, Card, StatusBadge } from '@/components/ui';
import type { SystemHealthSnapshot } from '../types';

interface OpsTelemetryPanelProps {
  health: SystemHealthSnapshot | null;
  loading?: boolean;
  onRefresh: () => void;
}

/** Operational infrastructure health and queue telemetry card for Platform Operators (/ops). */
export default function OpsTelemetryPanel({
  health,
  loading = false,
  onRefresh,
}: OpsTelemetryPanelProps) {
  return (
    <Card padding="md" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-stone-900">
              Telemetria de Infraestrutura &amp; Filas Operacionais
            </h2>
            <p className="text-xs text-stone-600">
              Monitorização em tempo real do PostgreSQL, broker Redis, storage privado e pendências.
            </p>
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          loading={loading}
          onClick={onRefresh}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Verificar Saúde
        </Button>
      </div>

      {health && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone={health.database.status === 'ok' ? 'success' : 'error'} dot>
              PostgreSQL:{' '}
              {health.database.status === 'ok'
                ? `${health.database.latency_ms ?? 0} ms`
                : 'Erro'}
            </StatusBadge>
            <StatusBadge
              tone={
                health.redis.status === 'ok'
                  ? 'success'
                  : health.redis.status === 'error'
                  ? 'error'
                  : 'neutral'
              }
              dot
            >
              Redis / Celery: {health.redis.status}
            </StatusBadge>
            <StatusBadge tone={health.private_storage.writable ? 'success' : 'error'} dot>
              Storage Privado: {health.private_storage.writable ? 'OK' : 'Bloqueado'}
            </StatusBadge>
            <StatusBadge tone={health.debug_mode ? 'warning' : 'success'} dot>
              Modo: {health.debug_mode ? 'DEBUG (Dev)' : 'Produção'}
            </StatusBadge>
            <StatusBadge tone="info">
              Beat: {health.celery_beat_tasks.length} tarefa(s)
            </StatusBadge>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-2.5">
              <span className="text-stone-500 block">Docs Pendentes</span>
              <strong className="text-base text-stone-900">{health.queues.pending_documents}</strong>
            </div>
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-2.5">
              <span className="text-stone-500 block">IBAN p/ Validar</span>
              <strong className="text-base text-stone-900">{health.queues.pending_iban_proofs}</strong>
            </div>
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-2.5">
              <span className="text-stone-500 block">Leads Novos</span>
              <strong className="text-base text-stone-900">{health.queues.new_demo_leads}</strong>
            </div>
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-2.5">
              <span className="text-stone-500 block">Erros Cloud</span>
              <strong className="text-base text-stone-900">
                {health.queues.cloud_integration_errors}
              </strong>
            </div>
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-2.5">
              <span className="text-stone-500 block">Erros ERP</span>
              <strong className="text-base text-stone-900">
                {health.queues.erp_connection_errors}
              </strong>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
