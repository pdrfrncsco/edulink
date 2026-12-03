'use client';

import React, { useEffect, useState } from 'react';
import { Activity, Building2, Inbox, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { Button, Card, SlideOverDrawer, TabPanel, Tabs, type TabOption } from '@/components/ui';
import { useIsLocalHost } from '@/lib/useIsLocalHost';
import { getSubTabFromUrl, syncSubTabToUrl } from './navigation';
import OpsAuditLogPanel from './ops/OpsAuditLogPanel';
import OpsDemoLeadsPanel from './ops/OpsDemoLeadsPanel';
import OpsProfilesTable from './ops/OpsProfilesTable';
import OpsSchoolInspector from './ops/OpsSchoolInspector';
import OpsSchoolsTable from './ops/OpsSchoolsTable';
import OpsTelemetryPanel from './ops/OpsTelemetryPanel';
import { type OpsSubTab, usePlatformOpsData } from './ops/usePlatformOpsData';
import type { FeedbackState, School } from './types';

interface PlatformOpsTabProps {
  schools: School[];
  schoolsLoading?: boolean;
  selectedSchoolId: string;
  onSelectSchool: (id: string) => void;
  onOperateSchool: (id: string) => void;
  onSchoolsUpdated: () => void;
  onFeedback: (fb: FeedbackState | null) => void;
}

const VALID_OPS_TABS: OpsSubTab[] = ['schools', 'profiles', 'leads', 'system'];

/**
 * Platform Operator Backoffice organized into 4 focused sub-tabs with lazy loading
 * and a right-docked `SlideOverDrawer` for school dossier review & pipeline flags.
 */
export default function PlatformOpsTab({
  schools,
  schoolsLoading = false,
  selectedSchoolId,
  onSelectSchool,
  onOperateSchool,
  onSchoolsUpdated,
  onFeedback,
}: PlatformOpsTabProps) {
  const isLocalHostBrowser = useIsLocalHost();
  const [opsTab, setOpsTab] = useState<OpsSubTab>('schools');
  const [inspectorOpen, setInspectorOpen] = useState(false);

  useEffect(() => {
    const requested = getSubTabFromUrl('opstab');
    if (requested && VALID_OPS_TABS.includes(requested as OpsSubTab)) {
      setOpsTab(requested as OpsSubTab);
    }
  }, []);

  const handleSelectOpsTab = (next: OpsSubTab) => {
    setOpsTab(next);
    syncSubTabToUrl(next, 'opstab');
  };

  const selectedSchool = schools.find((s) => s.id === selectedSchoolId) || null;
  const ops = usePlatformOpsData({
    activeTab: opsTab,
    selectedSchool,
    inspectorOpen,
    onSchoolsUpdated,
    onFeedback,
  });

  const activeSchoolsCount = schools.filter((s) => s.is_active).length;
  const officialDomainCount = schools.filter((s) => Boolean(s.domain)).length;
  const apdCompliantCount = schools.filter((s) => Boolean(s.apd_notified)).length;

  const secretaryCount = ops.profiles.filter((p) => p.role === 'SCHOOL_SECRETARY').length;
  const globalAdminsCount = ops.profiles.filter((p) => p.role === 'PLATFORM_ADMIN').length;

  const tabItems: TabOption<OpsSubTab>[] = [
    {
      id: 'schools',
      label: 'Escolas & Inspeção',
      badge: schools.length,
      icon: <Building2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'profiles',
      label: 'Contas & RBAC',
      badge: ops.profiles.length > 0 ? ops.profiles.length : undefined,
      icon: <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'leads',
      label: 'Pedidos Demo',
      badge: ops.leadsTotal > 0 ? ops.leadsTotal : undefined,
      icon: <Inbox className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'system',
      label: 'Saúde & Auditoria',
      icon: <Activity className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  const handleInspectSchool = (school: School) => {
    onSelectSchool(school.id);
    setInspectorOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={tabItems}
          value={opsTab}
          onChange={handleSelectOpsTab}
          ariaLabel="Subsecções operacionais do backoffice EduLink"
          idPrefix="platform-ops"
          variant="pills"
        />

        {selectedSchool && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => setInspectorOpen(true)}
          >
            Inspecionar: {selectedSchool.name}
          </Button>
        )}
      </div>

      <TabPanel idPrefix="platform-ops" tabId="schools" active={opsTab === 'schools'} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card padding="sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Escolas Registadas
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">
              {schools.length}{' '}
              <span className="text-xs font-semibold text-emerald-700">
                ({activeSchoolsCount} ativas)
              </span>
            </p>
          </Card>
          <Card padding="sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Domínios .edu.ao Ativos
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">
              {officialDomainCount}{' '}
              <span className="text-xs font-normal text-stone-500">
                de {schools.length}
              </span>
            </p>
          </Card>
          <Card padding="sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Conformidade APD
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">
              {apdCompliantCount}{' '}
              <span className="text-xs font-normal text-stone-500">
                notificadas
              </span>
            </p>
          </Card>
        </div>

        <OpsSchoolsTable
          schools={schools}
          selectedSchoolId={selectedSchoolId}
          isLocalHostBrowser={isLocalHostBrowser}
          busyId={ops.busyId}
          loading={schoolsLoading}
          onSelectSchool={onSelectSchool}
          onOperateSchool={onOperateSchool}
          onInspectSchool={handleInspectSchool}
          onToggleSchoolActive={ops.handleToggleSchoolActive}
        />
      </TabPanel>

      <TabPanel idPrefix="platform-ops" tabId="profiles" active={opsTab === 'profiles'} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Card padding="sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Contas de Secretaria
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">{secretaryCount}</p>
          </Card>
          <Card padding="sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Administradores Globais
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">{globalAdminsCount}</p>
          </Card>
        </div>

        <OpsProfilesTable
          profiles={ops.profiles}
          schools={schools}
          busyId={ops.busyId}
          loading={ops.fetchingProfiles}
          onRefresh={ops.loadProfiles}
          onUpdateProfile={ops.handleUpdateProfile}
        />
      </TabPanel>

      <TabPanel idPrefix="platform-ops" tabId="leads" active={opsTab === 'leads'}>
        <OpsDemoLeadsPanel
          leads={ops.demoLeads}
          pagination={{
            page: ops.leadsPage,
            pageSize: 50,
            totalCount: ops.leadsTotal,
            onPageChange: (nextPage) => ops.loadDemoLeads(nextPage),
          }}
          busyId={ops.busyId}
          loading={ops.fetchingLeads}
          onRefresh={() => ops.loadDemoLeads(ops.leadsPage)}
          onUpdateStatus={ops.handleUpdateLeadStatus}
        />
      </TabPanel>

      <TabPanel idPrefix="platform-ops" tabId="system" active={opsTab === 'system'} className="space-y-5">
        <OpsTelemetryPanel
          health={ops.systemHealth}
          loading={ops.fetchingHealth}
          onRefresh={ops.loadSystemHealth}
        />
        <OpsAuditLogPanel
          logs={ops.auditLogs}
          pagination={{
            page: ops.auditPage,
            pageSize: 50,
            totalCount: ops.auditTotal,
            onPageChange: (nextPage) => ops.loadAuditLogs(nextPage),
          }}
          loading={ops.fetchingAuditLogs}
          onRefresh={() => ops.loadAuditLogs(ops.auditPage)}
        />
      </TabPanel>

      <SlideOverDrawer
        open={Boolean(inspectorOpen && selectedSchool)}
        onClose={() => setInspectorOpen(false)}
        eyebrow="Inspecção Institucional"
        title={selectedSchool?.name || 'Inspecionar Escola'}
        description={
          selectedSchool
            ? `${selectedSchool.province} · ${selectedSchool.domain || 'Subdomínio de pré-visualização'}`
            : undefined
        }
        size="xl"
        headerActions={
          selectedSchool && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setInspectorOpen(false);
                onOperateSchool(selectedSchool.id);
              }}
            >
              Abrir Painel Escolar
            </Button>
          )
        }
      >
        {selectedSchool && (
          <OpsSchoolInspector
            selectedSchool={selectedSchool}
            documents={ops.documents}
            busyId={ops.busyId}
            loadingDocs={ops.fetchingDocs}
            onReviewDocument={ops.handleReviewDocument}
            onSavePipeline={ops.handleSaveSchoolPipeline}
            onOpenDocError={(message) => onFeedback({ type: 'error', message })}
          />
        )}
      </SlideOverDrawer>
    </div>
  );
}
