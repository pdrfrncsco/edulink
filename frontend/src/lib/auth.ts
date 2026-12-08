export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

const ACCESS_KEY = 'edulink_access_token';
const REFRESH_KEY = 'edulink_refresh_token';
const USER_KEY = 'edulink_auth_user';

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: 'PLATFORM_ADMIN' | 'SCHOOL_SECRETARY' | 'TEACHER' | 'STUDENT';
  school_id: string | null;
  school_name: string | null;
  school_domain: string | null;
  school_official_domain?: string | null;
  school_preview_slug?: string | null;
  school_primary_color?: string;
  school_logo_url?: string | null;
  school_is_active?: boolean | null;
  institution_type?: 'MED_K12' | 'MESCTI_HIGHER_ED' | null;
  is_canva_k12_eligible?: boolean | null;
  enable_erp_sync?: boolean;
  enable_benefits_club?: boolean;
  enable_online_payments?: boolean;
  academic_user: {
    id: string;
    full_name: string;
    role: 'STUDENT' | 'TEACHER' | 'STAFF';
    institutional_email: string;
    bi_or_student_id: string;
    is_active: boolean;
    academic_year: string | null;
    grade_class: string | null;
    enrollment_status: 'ACTIVE' | 'SUSPENDED' | 'TRANSFERRED' | 'GRADUATED' | null;
  } | null;
}

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(ACCESS_KEY);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function saveAuthSession(payload: { access: string; refresh: string; user: AuthUser }): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(ACCESS_KEY, payload.access);
  localStorage.setItem(REFRESH_KEY, payload.refresh);
  localStorage.setItem(USER_KEY, JSON.stringify(payload.user));
}

export function updateStoredUser(user: AuthUser): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

async function fetchWithOptionalTimeout(
  input: string,
  init: RequestInit,
  timeoutMs?: number
): Promise<Response> {
  if (!timeoutMs || typeof AbortController === 'undefined') {
    return fetch(input, init);
  }
  const controller = new AbortController();
  const externalSignal = init.signal;
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
    }
  }
  const timerId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timerId);
  }
}

async function tryRefreshAccessToken(timeoutMs?: number): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const refresh = localStorage.getItem(REFRESH_KEY);
  if (!refresh) return null;

  try {
    const res = await fetchWithOptionalTimeout(
      `${API_BASE}/auth/refresh/`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      },
      timeoutMs
    );
    if (!res.ok) {
      clearAuthSession();
      return null;
    }
    const data = await res.json();
    if (data.access) {
      localStorage.setItem(ACCESS_KEY, data.access);
      if (data.refresh) localStorage.setItem(REFRESH_KEY, data.refresh);
      return data.access;
    }
  } catch {
    return null;
  }
  return null;
}

export async function authFetch(
  path: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<Response> {
  const { timeoutMs, ...fetchInit } = init;
  const token = getAccessToken();
  const headers = new Headers(fetchInit.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res = await fetchWithOptionalTimeout(`${API_BASE}${path}`, { ...fetchInit, headers }, timeoutMs);
  if (res.status === 401) {
    const refreshed = await tryRefreshAccessToken(timeoutMs);
    if (refreshed) {
      headers.set('Authorization', `Bearer ${refreshed}`);
      res = await fetchWithOptionalTimeout(`${API_BASE}${path}`, { ...fetchInit, headers }, timeoutMs);
    }
  }
  return res;
}

export async function openProtectedDocument(path: string): Promise<void> {
  const normalizedPath = path.startsWith('/api/v1/') ? path.slice('/api/v1'.length) : path;
  const res = await authFetch(normalizedPath);
  if (!res.ok) {
    throw new Error(`Não foi possível abrir o documento (HTTP ${res.status}).`);
  }
  const blob = await res.blob();
  const contentType = res.headers.get('content-type') || blob.type || 'application/octet-stream';
  const typedBlob = new Blob([blob], { type: contentType });
  const blobUrl = URL.createObjectURL(typedBlob);
  window.open(blobUrl, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

export async function openProtectedHtml(path: string): Promise<void> {
  return openProtectedDocument(path);
}
