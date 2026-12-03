'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertBanner,
  Button,
  Card,
  ConfirmModal,
  DataTable,
  Modal,
  StatusBadge,
  type DataTableColumn,
} from '@/components/ui';
import CsvImportPanel from './CsvImportPanel';
import DirectoryToolbar from './directory/DirectoryToolbar';
import PromoteYearModal from './directory/PromoteYearModal';
import SingleUserFormModal from './directory/SingleUserFormModal';
import { buildWhatsAppHref } from '@/lib/formatters';
import { type AcademicUser, apiJson, type FeedbackState } from './types';

interface DirectoryTabProps {
  schoolId: string;
  officialDomain?: string | null;
  onFeedback: (fb: FeedbackState | null) => void;
  onDirectoryUpdated: () => void;
}

/** Academic directory CSV/Excel importer and enrollment lifecycle panel with suspension confirmation. */
export default function DirectoryTab({
  schoolId,
  officialDomain,
  onFeedback,
  onDirectoryUpdated,
}: DirectoryTabProps) {
  const [users, setUsers] = useState<AcademicUser[]>([]);
  const [usersPage, setUsersPage] = useState(1);
  const [usersTotal, setUsersTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(Boolean(schoolId));
  const [confirmSuspendUser, setConfirmSuspendUser] = useState<AcademicUser | null>(null);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [promoteYearOpen, setPromoteYearOpen] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);

  const loadUsers = async (nextPage = usersPage) => {
    if (!schoolId) {
      setUsers([]);
      setUsersTotal(0);
      setUsersPage(1);
      setFetching(false);
      return;
    }
    setFetching(true);
    try {
      const qs = new URLSearchParams({ school: schoolId, page: String(nextPage) });
      if (searchQuery.trim()) qs.set('search', searchQuery.trim());
      const data = await apiJson<{ count?: number; results: AcademicUser[] }>(
        `/directory/users/?${qs.toString()}`
      );
      const rows = data.results || [];
      setUsers(rows);
      setUsersTotal(data.count ?? rows.length);
      setUsersPage(nextPage);
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    loadUsers(1);
  }, [schoolId]);

  const executeEnrollmentStatusChange = async (
    user: AcademicUser,
    nextStatus: 'ACTIVE' | 'SUSPENDED'
  ) => {
    if (!user.active_enrollment) return;
    setLoading(true);
    onFeedback(null);
    try {
      await apiJson(`/directory/enrollments/${user.active_enrollment.id}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      onFeedback({
        type: 'success',
        message:
          nextStatus === 'SUSPENDED'
            ? `Matrícula de ${user.full_name} suspensa — revogação automática de nuvem e QR Code disparada.`
            : `Matrícula de ${user.full_name} reativada — re-sincronização na nuvem disparada.`,
      });
      setConfirmSuspendUser(null);
      await loadUsers();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleSendActivationInvite = async (userId: string) => {
    onFeedback(null);
    try {
      const res = await apiJson<{ message: string }>(
        `/directory/users/${userId}/send-activation-email/`,
        { method: 'POST' }
      );
      onFeedback({ type: 'success', message: res.message });
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    }
  };

  const handleBulkActivationInvites = async () => {
    if (!schoolId) return;
    setLoading(true);
    onFeedback(null);
    try {
      const res = await apiJson<{ sent: number }>('/directory/users/send-bulk-activation-emails/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ school_id: schoolId }),
      });
      onFeedback({
        type: 'success',
        message: `Convites de ativação enviados para ${res.sent} conta(s) pendente(s).`,
      });
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const hasLegacyDemoEmails = Boolean(
    officialDomain &&
      users.some((u) => !u.institutional_email.toLowerCase().endsWith(`@${officialDomain.toLowerCase()}`))
  );

  const handleMigrateDomainEmails = async () => {
    if (!schoolId) return;
    setLoading(true);
    onFeedback(null);
    try {
      const res = await apiJson<{ domain: string; migrated_count: number }>(
        '/directory/users/migrate-domain/',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ school_id: schoolId }),
        }
      );
      onFeedback({
        type: 'success',
        message: `${res.migrated_count} endereço(s) convertido(s) para o domínio oficial @${res.domain}.`,
      });
      await loadUsers();
      onDirectoryUpdated();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const columns: DataTableColumn<AcademicUser>[] = [
    {
      key: 'name',
      header: 'Nome',
      isRowHeader: true,
      render: (u) => (
        <div>
          <span className="font-semibold text-stone-900 block">{u.full_name}</span>
          <span className="block text-[11px] tabular-nums font-normal text-stone-500">
            {u.bi_or_student_id}
          </span>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Papel',
      render: (u) =>
        u.role === 'TEACHER' ? 'Professor' : u.role === 'STAFF' ? 'Administrativo' : 'Estudante',
    },
    {
      key: 'email',
      header: 'E-mail Institucional',
      cellClassName: 'font-mono text-xs text-teal-800',
      render: (u) => u.institutional_email,
    },
    {
      key: 'class',
      header: 'Turma / Ano',
      render: (u) =>
        u.active_enrollment
          ? `${u.active_enrollment.grade_class} (${u.active_enrollment.academic_year})`
          : 'Sem turma',
    },
    {
      key: 'status',
      header: 'Matrícula',
      render: (u) =>
        u.active_enrollment ? (
          <StatusBadge tone={u.active_enrollment.status === 'ACTIVE' ? 'success' : 'error'} dot>
            {u.active_enrollment.status === 'ACTIVE' ? 'Ativa' : u.active_enrollment.status}
          </StatusBadge>
        ) : (
          '—'
        ),
    },
    {
      key: 'actions',
      header: 'Ação',
      render: (u) => (
        <div className="flex flex-wrap gap-1.5">
          {u.active_enrollment && (
            <Button
              type="button"
              size="sm"
              variant={u.active_enrollment.status === 'ACTIVE' ? 'danger' : 'outline'}
              onClick={() =>
                u.active_enrollment?.status === 'ACTIVE'
                  ? setConfirmSuspendUser(u)
                  : executeEnrollmentStatusChange(u, 'ACTIVE')
              }
            >
              {u.active_enrollment.status === 'ACTIVE' ? 'Suspender' : 'Reativar'}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleSendActivationInvite(u.id)}
          >
            Convidar
          </Button>
          {buildWhatsAppHref(u.phone) && (
            <a
              href={
                buildWhatsAppHref(
                  u.phone,
                  `Olá ${u.full_name}, a sua conta académica (${u.institutional_email}) está pronta na EduLink. Aceda ao Podo Aluno/Docente e clique em "Ativar Conta" com o BI/Processo ${u.bi_or_student_id}.`
                ) || '#'
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
            >
              WhatsApp
            </a>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-4">
        <DirectoryToolbar
          schoolId={schoolId}
          userCount={usersTotal || users.length}
          searchQuery={searchQuery}
          loading={loading}
          onChangeSearchQuery={setSearchQuery}
          onSearchSubmit={(e) => {
            e.preventDefault();
            loadUsers(1);
          }}
          onSendBulkInvites={handleBulkActivationInvites}
          onOpenAddUser={() => setAddUserOpen(true)}
          onOpenPromoteYear={() => setPromoteYearOpen(true)}
          onOpenCsvImport={() => setCsvModalOpen(true)}
        />

        {hasLegacyDemoEmails && officialDomain && (
          <AlertBanner
            tone="info"
            action={
              <Button
                type="button"
                size="sm"
                loading={loading}
                onClick={handleMigrateDomainEmails}
              >
                Converter para @{officialDomain}
              </Button>
            }
          >
            Existem contas importadas durante a demonstração que ainda utilizam o domínio provisório.
            Converta-as para o domínio definitivo <code>@{officialDomain}</code> antes de provisionar no
            Google Workspace / Microsoft 365.
          </AlertBanner>
        )}

        <DataTable
          columns={columns}
          data={users}
          getRowKey={(u) => u.id}
          caption="Lista de estudantes e professores da escola"
          labelledBy="directory-table-caption"
          pagination={{
            page: usersPage,
            pageSize: 50,
            totalCount: usersTotal,
            onPageChange: (nextPage) => loadUsers(nextPage),
          }}
          loading={fetching}
          emptyTitle={
            schoolId
              ? 'Nenhum utilizador encontrado para esta escola'
              : 'Selecione uma escola primeiro'
          }
          emptyDescription="Clique em Importar Excel / CSV para carregamento em lote ou em Adicionar Pessoa."
        />
      </Card>

      <Modal
        open={csvModalOpen}
        onClose={() => !loading && setCsvModalOpen(false)}
        title="Importar Alunos e Docentes (Excel / CSV)"
        description="Carregue ficheiros .xlsx ou .csv para criar matrículas em massa e gerar contas .edu.ao."
        size="xl"
      >
        <CsvImportPanel
          schoolId={schoolId}
          loading={loading}
          onSetLoading={setLoading}
          onFeedback={onFeedback}
          onImported={async () => {
            await loadUsers();
            onDirectoryUpdated();
            setCsvModalOpen(false);
          }}
        />
      </Modal>

      <SingleUserFormModal
        open={addUserOpen}
        schoolId={schoolId}
        onClose={() => setAddUserOpen(false)}
        onFeedback={onFeedback}
        onCreated={async () => {
          await loadUsers();
          onDirectoryUpdated();
        }}
      />

      <PromoteYearModal
        open={promoteYearOpen}
        schoolId={schoolId}
        onClose={() => setPromoteYearOpen(false)}
        onFeedback={onFeedback}
        onPromoted={async () => {
          await loadUsers();
          onDirectoryUpdated();
        }}
      />

      <ConfirmModal
        open={Boolean(confirmSuspendUser)}
        onClose={() => setConfirmSuspendUser(null)}
        onConfirm={() => {
          if (confirmSuspendUser) executeEnrollmentStatusChange(confirmSuspendUser, 'SUSPENDED');
        }}
        destructive
        loading={loading}
        title={`Suspender matrícula de ${confirmSuspendUser?.full_name}?`}
        description="Esta ação suspende imediatamente a conta Google Workspace / Microsoft 365 e invalida o Cartão Digital QR na verificação pública."
        confirmLabel="Suspender Matrícula"
      />
    </div>
  );
}
