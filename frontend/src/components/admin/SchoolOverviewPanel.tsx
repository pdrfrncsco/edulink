'use client';

import React from 'react';
import { ArrowRight, Building2, CheckCircle2, Clock } from 'lucide-react';
import { Button, Card, EmptyState, StatusBadge } from '@/components/ui';
import { resolveEffectiveHost, STAGE_META, type SectionKey } from './navigation';
import type { FeedbackState, School, SetupStage } from './types';

interface SchoolOverviewPanelProps {
  activeSchool: School | null;
  isPlatformAdmin: boolean;
  onNavigate: (section: SectionKey) => void;
  onFeedback: (fb: FeedbackState | null) => void;
  onSchoolUpdated: () => void | Promise<void>;
}

/**
 * Focused executive activation overview showing 4 core KPIs, the 4-step institutional
 * setup pipeline, and prioritized next actions linking directly to dedicated task tabs.
 */
export default function SchoolOverviewPanel({
  activeSchool,
  isPlatformAdmin,
  onNavigate,
}: SchoolOverviewPanelProps) {
  if (!activeSchool) {
    return (
      <Card padding="lg">
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="Nenhuma instituição selecionada"
          description="Crie uma instituição no Onboarding ou selecione uma escola existente para acompanhar métricas e ativações."
          action={
            isPlatformAdmin ? (
              <Button size="sm" onClick={() => onNavigate('onboarding')}>
                Abrir Onboarding
              </Button>
            ) : undefined
          }
        />
      </Card>
    );
  }

  const pipelineCards: {
    title: string;
    stage: SetupStage;
    actionLabel: string;
    target: SectionKey;
  }[] = [
    {
      title: '1. Domínio .edu.ao & DNS',
      stage: (activeSchool.dns_status || (activeSchool.domain ? 'SUBMITTED' : 'PENDING_DOCS')) as SetupStage,
      actionLabel: 'Configurar DNS',
      target: 'domains',
    },
    {
      title: '2. Google Workspace',
      stage: (activeSchool.google_status || 'NOT_STARTED') as SetupStage,
      actionLabel: 'Provisionar Contas',
      target: 'provisioning',
    },
    {
      title: '3. Microsoft 365 (A1)',
      stage: (activeSchool.microsoft_status || 'NOT_STARTED') as SetupStage,
      actionLabel: 'Gerir Integração',
      target: 'provisioning',
    },
    {
      title: '4. Canva Educação',
      stage: (activeSchool.canva_status ||
        (activeSchool.institution_type === 'MESCTI_HIGHER_ED' ? 'NOT_ELIGIBLE' : 'NOT_STARTED')) as SetupStage,
      actionLabel: 'Ver Acessos SSO',
      target: 'provisioning',
    },
  ];

  const docsCount = activeSchool.documents_uploaded_count ?? 0;
  const studentsCount = activeSchool.total_students ?? 0;
  const effectiveHost = resolveEffectiveHost(activeSchool);

  const nextActions: {
    title: string;
    detail: string;
    actionLabel: string;
    target: SectionKey;
    done: boolean;
  }[] = [
    {
      title: 'Logótipo, Site Público e Documentos Legais',
      detail: `${docsCount}/4 documentos submetidos · Host atual: ${effectiveHost || 'em configuração'}`,
      actionLabel: 'Abrir Site, Logótipo & Docs',
      target: 'identity_site',
      done: docsCount >= 4 && Boolean(activeSchool.logo_url),
    },
    {
      title: 'Registo e Apontamento DNS (.edu.ao)',
      detail: activeSchool.domain
        ? `Domínio institucional: ${activeSchool.domain}`
        : 'Subdomínio SaaS ativo apenas para pré-visualização comercial',
      actionLabel: 'Configurar Domínio',
      target: 'domains',
      done: activeSchool.dns_status === 'APPROVED',
    },
    {
      title: 'Directório de Alunos e Docentes',
      detail: `${studentsCount} estudantes e ${activeSchool.total_teachers ?? 0} docentes registados`,
      actionLabel: 'Gerir Alunos & CSV',
      target: 'directory',
      done: studentsCount > 0,
    },
    {
      title: 'Dossiê e Consentimentos Lei n.º 22/11 (APD)',
      detail: activeSchool.apd_notified
        ? `Dossiê ${activeSchool.apd_dossier_number || 'notificado'}`
        : 'Dossiê de proteção de dados ainda por concluir',
      actionLabel: 'Abrir Conformidade APD',
      target: 'compliance',
      done: Boolean(activeSchool.apd_notified),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card padding="sm">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Estudantes Ativos
          </span>
          <p className="text-2xl font-bold tabular-nums text-stone-900 mt-1">{studentsCount}</p>
          <button
            type="button"
            onClick={() => onNavigate('directory')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
          >
            Gerir directório <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </Card>

        <Card padding="sm">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Docentes
          </span>
          <p className="text-2xl font-bold tabular-nums text-stone-900 mt-1">
            {activeSchool.total_teachers ?? 0}
          </p>
          <span className="mt-2 block text-[11px] text-stone-500">
            {activeSchool.institution_type === 'MESCTI_HIGHER_ED'
              ? 'Ensino Superior (MESCTI)'
              : 'Ensino Geral / Técnico (MED)'}
          </span>
        </Card>

        <Card padding="sm">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Dossiê Documental
          </span>
          <p className="text-2xl font-bold tabular-nums text-stone-900 mt-1">{docsCount} / 4</p>
          <button
            type="button"
            onClick={() => onNavigate('identity_site')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
          >
            Site, Logótipo & Docs <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </Card>

        <Card padding="sm">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Conformidade APD
          </span>
          <div className="mt-1.5">
            <StatusBadge tone={activeSchool.apd_notified ? 'success' : 'warning'} size="md" dot>
              {activeSchool.apd_notified ? 'Notificado' : 'Pendente'}
            </StatusBadge>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('compliance')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
          >
            {activeSchool.apd_dossier_number
              ? `Dossiê ${activeSchool.apd_dossier_number}`
              : 'Gerar dossiê Lei n.º 22/11'}
            {!activeSchool.apd_dossier_number && <ArrowRight className="h-3 w-3" aria-hidden="true" />}
          </button>
        </Card>
      </div>

      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-sm font-bold tracking-tight text-stone-900">
              Estado de Ativação Institucional
            </h2>
            <p className="text-xs text-stone-500">
              Acompanhamento das acreditações oficiais geridas em nome de {activeSchool.name}.
            </p>
          </div>
          <span className="text-[11px] text-stone-500">
            NIF <span className="font-mono text-stone-700">{activeSchool.nif}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {pipelineCards.map((card) => {
            const meta = STAGE_META[card.stage] || STAGE_META.NOT_STARTED;
            return (
              <Card key={card.title} variant="muted" padding="sm" className="flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-stone-900 block">{card.title}</span>
                  <StatusBadge tone={meta.tone} dot>
                    {meta.label}
                  </StatusBadge>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(card.target)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 text-left"
                >
                  {card.actionLabel} <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </Card>
            );
          })}
        </div>
      </Card>

      <Card padding="md" className="space-y-3">
        <div>
          <h2 className="font-heading text-sm font-bold tracking-tight text-stone-900">
            Próximas Ações Recomendadas
          </h2>
          <p className="text-xs text-stone-500">
            Cada etapa abre o separador dedicado para evitar páginas extensas numa só vista.
          </p>
        </div>

        <ul className="divide-y divide-stone-100">
          {nextActions.map((item) => (
            <li key={item.title} className="py-3 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                {item.done ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900">{item.title}</p>
                  <p className="text-[11px] text-stone-500 truncate">{item.detail}</p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant={item.done ? 'ghost' : 'outline'}
                onClick={() => onNavigate(item.target)}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {item.actionLabel}
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
