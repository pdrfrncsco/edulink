'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type AdminUserProfile,
  apiJson,
  type AuditLogItem,
  type DemoLeadItem,
  type DemoLeadStatus,
  type FeedbackState,
  type OnboardingDocumentItem,
  type School,
  type SetupStage,
  type SystemHealthSnapshot,
} from '../types';

export type OpsSubTab = 'schools' | 'profiles' | 'leads' | 'system';

interface UsePlatformOpsDataArgs {
  activeTab: OpsSubTab;
  selectedSchool: School | null;
  inspectorOpen: boolean;
  onSchoolsUpdated: () => void;
  onFeedback: (fb: FeedbackState | null) => void;
}

/**
 * Coordinates lazy-loaded `/ops` sub-tab data fetching and mutations for RBAC profiles,
 * commercial demo leads, system health, audit logs, and inspected school documents.
 */
export function usePlatformOpsData({
  activeTab,
  selectedSchool,
  inspectorOpen,
  onSchoolsUpdated,
  onFeedback,
}: UsePlatformOpsDataArgs) {
  const [profiles, setProfiles] = useState<AdminUserProfile[]>([]);
  const [demoLeads, setDemoLeads] = useState<DemoLeadItem[]>([]);
  const [leadsPage, setLeadsPage] = useState(1);
  const [leadsTotal, setLeadsTotal] = useState(0);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotal, setAuditTotal] = useState(0);
  const [systemHealth, setSystemHealth] = useState<SystemHealthSnapshot | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [fetchingProfiles, setFetchingProfiles] = useState(false);
  const [fetchingLeads, setFetchingLeads] = useState(false);
  const [fetchingAuditLogs, setFetchingAuditLogs] = useState(false);
  const [fetchingHealth, setFetchingHealth] = useState(false);
  const [fetchingDocs, setFetchingDocs] = useState(false);
  const [documents, setDocuments] = useState<OnboardingDocumentItem[]>([]);

  const loadedTabsRef = useRef<Set<OpsSubTab>>(new Set());

  const loadProfiles = useCallback(async () => {
    setFetchingProfiles(true);
    try {
      const data = await apiJson<{ results?: AdminUserProfile[] } | AdminUserProfile[]>(
        '/auth/profiles/'
      );
      setProfiles(Array.isArray(data) ? data : data.results || []);
    } catch (err: any) {
      onFeedback({
        type: 'error',
        message: err.message || 'Erro ao carregar contas da plataforma.',
      });
    } finally {
      setFetchingProfiles(false);
    }
  }, [onFeedback]);

  const loadDemoLeads = useCallback(
    async (nextPage = leadsPage) => {
      setFetchingLeads(true);
      try {
        const data = await apiJson<{ count?: number; results?: DemoLeadItem[] } | DemoLeadItem[]>(
          `/tenants/demo-leads/?page=${nextPage}`
        );
        if (Array.isArray(data)) {
          setDemoLeads(data);
          setLeadsTotal(data.length);
        } else {
          const rows = data.results || [];
          setDemoLeads(rows);
          setLeadsTotal(data.count ?? rows.length);
        }
        setLeadsPage(nextPage);
      } catch {
        setDemoLeads([]);
      } finally {
        setFetchingLeads(false);
      }
    },
    [leadsPage]
  );

  const loadAuditLogs = useCallback(
    async (nextPage = auditPage) => {
      setFetchingAuditLogs(true);
      try {
        const data = await apiJson<{ count?: number; results?: AuditLogItem[] } | AuditLogItem[]>(
          `/tenants/audit-logs/?page=${nextPage}`
        );
        if (Array.isArray(data)) {
          setAuditLogs(data);
          setAuditTotal(data.length);
        } else {
          const rows = data.results || [];
          setAuditLogs(rows);
          setAuditTotal(data.count ?? rows.length);
        }
        setAuditPage(nextPage);
      } catch {
        setAuditLogs([]);
      } finally {
        setFetchingAuditLogs(false);
      }
    },
    [auditPage]
  );

  const loadSystemHealth = useCallback(async () => {
    setFetchingHealth(true);
    try {
      const data = await apiJson<SystemHealthSnapshot>('/tenants/system-health/');
      setSystemHealth(data);
    } catch {
      setSystemHealth(null);
    } finally {
      setFetchingHealth(false);
    }
  }, []);

  const loadSchoolDocuments = useCallback(async (schoolIdToLoad: string) => {
    if (!schoolIdToLoad) {
      setDocuments([]);
      setFetchingDocs(false);
      return;
    }
    setFetchingDocs(true);
    try {
      const docs = await apiJson<OnboardingDocumentItem[]>(
        `/tenants/${schoolIdToLoad}/documents/`
      );
      setDocuments(Array.isArray(docs) ? docs : []);
    } catch {
      setDocuments([]);
    } finally {
      setFetchingDocs(false);
    }
  }, []);

  useEffect(() => {
    if (loadedTabsRef.current.has(activeTab)) return;
    loadedTabsRef.current.add(activeTab);

    if (activeTab === 'profiles') {
      loadProfiles();
    } else if (activeTab === 'leads') {
      loadDemoLeads(1);
    } else if (activeTab === 'system') {
      loadSystemHealth();
      loadAuditLogs(1);
    }
  }, [activeTab, loadAuditLogs, loadDemoLeads, loadProfiles, loadSystemHealth]);

  useEffect(() => {
    if (inspectorOpen && selectedSchool) {
      loadSchoolDocuments(selectedSchool.id);
    } else if (!selectedSchool) {
      setDocuments([]);
    }
  }, [inspectorOpen, selectedSchool?.id, loadSchoolDocuments]);

  const handleReviewDocument = async (
    doc: OnboardingDocumentItem,
    decision: 'APPROVED' | 'REJECTED',
    notes: string
  ) => {
    if (!selectedSchool) return;
    setBusyId(doc.id);
    onFeedback(null);
    try {
      await apiJson(`/tenants/${selectedSchool.id}/documents/${doc.id}/review/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: decision, review_notes: notes }),
      });
      onFeedback({
        type: 'success',
        message: `Documento "${doc.doc_type_label}" marcado como ${
          decision === 'APPROVED' ? 'Validado' : 'Rejeitado'
        }.`,
      });
      await loadSchoolDocuments(selectedSchool.id);
      onSchoolsUpdated();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSchoolPipeline = async (payload: {
    domain: string | null;
    dns_status: SetupStage;
    google_status: SetupStage;
    microsoft_status: SetupStage;
    canva_status: SetupStage;
    enable_erp_sync: boolean;
    enable_benefits_club: boolean;
    enable_online_payments: boolean;
  }) => {
    if (!selectedSchool) return;
    setBusyId(selectedSchool.id);
    onFeedback(null);
    try {
      await apiJson(`/tenants/schools/${selectedSchool.id}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      onFeedback({
        type: 'success',
        message: `Pipeline, domínio e feature flags de ${selectedSchool.name} atualizados.`,
      });
      onSchoolsUpdated();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSchoolActive = async (school: School) => {
    setBusyId(school.id);
    onFeedback(null);
    try {
      const res = await apiJson<{ message: string; is_active: boolean }>(
        `/tenants/schools/${school.id}/toggle_active/`,
        { method: 'POST' }
      );
      onFeedback({ type: 'success', message: res.message });
      onSchoolsUpdated();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateProfile = async (
    profile: AdminUserProfile,
    patch: Partial<{ role: AdminUserProfile['role']; school: string | null; user_is_active: boolean }>
  ) => {
    setBusyId(profile.id);
    onFeedback(null);
    try {
      await apiJson(`/auth/profiles/${profile.id}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      onFeedback({
        type: 'success',
        message: `Perfil de ${profile.email} atualizado com sucesso.`,
      });
      await loadProfiles();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateLeadStatus = async (lead: DemoLeadItem, status: DemoLeadStatus) => {
    setBusyId(lead.id);
    onFeedback(null);
    try {
      await apiJson(`/tenants/demo-leads/${lead.id}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      onFeedback({
        type: 'success',
        message: `Estado comercial de ${lead.school_name} atualizado.`,
      });
      await loadDemoLeads();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      setBusyId(null);
    }
  };

  return {
    profiles,
    demoLeads,
    leadsPage,
    leadsTotal,
    auditLogs,
    auditPage,
    auditTotal,
    systemHealth,
    documents,
    busyId,
    fetchingProfiles,
    fetchingLeads,
    fetchingAuditLogs,
    fetchingHealth,
    fetchingDocs,
    loadProfiles,
    loadDemoLeads,
    loadAuditLogs,
    loadSystemHealth,
    handleReviewDocument,
    handleSaveSchoolPipeline,
    handleToggleSchoolActive,
    handleUpdateProfile,
    handleUpdateLeadStatus,
  };
}
