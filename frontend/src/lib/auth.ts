export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

const ACCESS_KEY = 'edulink_access_token';
const REFRESH_KEY = 'edulink_refresh_token';
const USER_KEY = 'edulink_auth_user';
const OFFLINE_PASSPORT_CACHE_KEY = 'edulink_offline_passport_cache';

let refreshInFlight: Promise<string | null> | null = null;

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
  localStorage.removeItem(OFFLINE_PASSPORT_CACHE_KEY);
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

async function performRefreshAccessToken(timeoutMs?: number): Promise<string | null> {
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

async function tryRefreshAccessToken(timeoutMs?: number): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  if (!refreshInFlight) {
    refreshInFlight = performRefreshAccessToken(timeoutMs).finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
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
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    return openSandboxedHtmlResponse(res);
  }
  const blob = await res.blob();
  const safeType = contentType || blob.type || 'application/octet-stream';
  const typedBlob = new Blob([blob], { type: safeType });
  const blobUrl = URL.createObjectURL(typedBlob);
  window.open(blobUrl, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

async function openSandboxedHtmlResponse(res: Response): Promise<void> {
  const htmlText = await res.text();
  // Remove quaisquer scripts inline residuais e isola em iframe sandboxed sem allow-same-origin
  const strippedHtml = htmlText.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  const popup = window.open('about:blank', '_blank');
  if (!popup) {
    const fallbackBlob = new Blob([strippedHtml], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(fallbackBlob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  const doc = popup.document;
  doc.open();
  doc.write(`<!DOCTYPE html>
<html lang="pt-AO">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Visualização Segura de Documento — EduLink</title>
  <style>
    html, body { margin: 0; padding: 0; height: 100%; background: #f5f5f4; font-family: system-ui, sans-serif; }
    .toolbar { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; background: #1c1917; color: #fafaf9; font-size: 13px; }
    .toolbar button { background: #0f766e; color: #fff; border: 0; border-radius: 6px; padding: 6px 14px; font-weight: 600; cursor: pointer; }
    iframe { width: 100%; height: calc(100% - 46px); border: 0; background: #fff; }
    @media print { .toolbar { display: none; } iframe { height: 100%; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>EduLink Angola — Visualizador Isolado</span>
    <button type="button" id="edulink-print-btn">Imprimir / Guardar PDF</button>
  </div>
  <iframe id="edulink-sandbox-frame" sandbox="allow-modals" referrerpolicy="no-referrer"></iframe>
</body>
</html>`);
  doc.close();
  const frame = doc.getElementById('edulink-sandbox-frame') as HTMLIFrameElement | null;
  if (frame) {
    frame.srcdoc = strippedHtml;
  }
  const printBtn = doc.getElementById('edulink-print-btn');
  if (printBtn) {
    printBtn.addEventListener('click', () => {
      popup.print();
    });
  }
}

export async function openProtectedHtml(path: string): Promise<void> {
  const normalizedPath = path.startsWith('/api/v1/') ? path.slice('/api/v1'.length) : path;
  const res = await authFetch(normalizedPath);
  if (!res.ok) {
    throw new Error(`Não foi possível abrir o documento HTML (HTTP ${res.status}).`);
  }
  await openSandboxedHtmlResponse(res);
}
