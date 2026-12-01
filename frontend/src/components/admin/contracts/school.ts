export type SetupStage =
  | 'NOT_STARTED'
  | 'PENDING_DOCS'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'ACTION_REQUIRED'
  | 'NOT_ELIGIBLE';

export interface SchoolNoticeItem {
  title: string;
  body: string;
  published_at?: string;
  category?: 'AVISO' | 'EVENTO' | 'URGENTE';
}

export interface SchoolCalendarItem {
  phase: string;
  period: string;
  audience?: string;
  notes?: string;
}

export interface SchoolProgramItem {
  name: string;
  level: string;
  shift?: string;
  description?: string;
}

export interface School {
  id: string;
  name: string;
  institution_type?: 'MED_K12' | 'MESCTI_HIGHER_ED';
  is_canva_k12_eligible?: boolean;
  nif: string;
  alvara_med_mescti: string;
  preview_slug?: string;
  domain: string | null;
  effective_site_host?: string;
  primary_color: string;
  logo_url?: string | null;
  contact_email: string;
  phone: string;
  province: string;
  municipality: string;
  address: string;
  about_text: string;
  public_notices?: SchoolNoticeItem[];
  enrollment_calendar?: SchoolCalendarItem[];
  academic_programs?: SchoolProgramItem[];
  is_active: boolean;
  apd_notified: boolean;
  apd_dossier_number: string;
  dns_status?: SetupStage;
  google_status?: SetupStage;
  microsoft_status?: SetupStage;
  canva_status?: SetupStage;
  documents_uploaded_count?: number;
  documents_approved_count?: number;
  onboarding_documents?: OnboardingDocumentItem[];
  accreditation_readiness?: AccreditationReadiness;
  enable_erp_sync?: boolean;
  enable_benefits_club?: boolean;
  enable_online_payments?: boolean;
  total_students?: number;
  total_teachers?: number;
  active_integrations?: string[];
}

export interface AccreditationProviderCheck {
  ready: boolean;
  eligible_free?: boolean;
  summary: string;
  missing: string[];
}

export interface AccreditationReadiness {
  is_demo_only: boolean;
  site_privacy_url: string;
  apd_compliant: boolean;
  providers: {
    domain_and_docs: AccreditationProviderCheck;
    google_workspace: AccreditationProviderCheck;
    microsoft_365: AccreditationProviderCheck;
    canva_education: AccreditationProviderCheck;
  };
}

export interface OnboardingDocumentItem {
  id: string;
  school: string;
  doc_type: 'ALVARA_MED_MESCTI' | 'NIF_CARD' | 'DIRECTOR_BI' | 'TECHNICAL_MANDATE' | 'APD_DOSSIER';
  doc_type_label: string;
  file: string;
  file_name?: string;
  download_path?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  status_label: string;
  review_notes: string;
  verified_at: string | null;
  created_at: string;
}

export type DemoLeadStatus = 'NEW' | 'CONTACTED' | 'DEMO_SCHEDULED' | 'CONVERTED' | 'ARCHIVED';

export interface DemoLeadItem {
  id: string;
  director_name: string;
  school_name: string;
  phone: string;
  email: string;
  province: string;
  source: string;
  status: DemoLeadStatus;
  status_label?: string;
  notes: string;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_email: string;
  school: string | null;
  school_name: string;
  action: string;
  target_type: string;
  target_id: string;
  summary: string;
  created_at: string;
}

export interface SystemHealthSnapshot {
  debug_mode: boolean;
  database: { status: string; latency_ms: number | null; error?: string };
  redis: { status: string; error?: string };
  private_storage: { status: string; writable: boolean };
  celery_beat_tasks: string[];
  queues: {
    pending_documents: number;
    pending_iban_proofs: number;
    new_demo_leads: number;
    cloud_integration_errors: number;
    erp_connection_errors: number;
  };
}
