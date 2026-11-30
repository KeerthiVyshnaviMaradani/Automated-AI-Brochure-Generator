import type {
  BrochureContent,
  BrochureCustomization,
  BrochureSection,
  DownloadRecord,
  SavedBrochure,
  User,
  WebsiteAnalysis,
} from '../types/brochure';

const TOKEN_KEY = 'webbrochure_auth_token';
const USER_KEY = 'webbrochure_auth_user';
const LOCAL_BROCHURES_KEY = 'webbrochure_saved_brochures';
const LOCAL_DOWNLOADS_KEY = 'webbrochure_download_history';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function storeAuthSession(user: User, token: string) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) errMsg = body.error;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }
  return res.json();
}

export async function analyzeWebsiteApi(url: string): Promise<WebsiteAnalysis> {
  const res = await apiFetch<{ success: boolean; analysis: WebsiteAnalysis }>('/api/website/analyze', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
  return res.analysis;
}

export async function generateBrochureApi(params: {
  analysis: WebsiteAnalysis;
  purpose: string;
  pageCount: 1 | 2 | 3;
}): Promise<BrochureContent> {
  const res = await apiFetch<{ success: boolean; brochure: BrochureContent }>('/api/brochure/generate', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.brochure;
}

export async function rewriteSectionApi(params: {
  section: BrochureSection;
  instruction: string;
  purpose: string;
}): Promise<BrochureSection> {
  const res = await apiFetch<{ success: boolean; section: BrochureSection }>('/api/brochure/rewrite', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.section;
}

export async function verifyBrochureApi(params: {
  brochureData: BrochureContent;
  analysis: WebsiteAnalysis | null;
}) {
  return apiFetch<{
    success: boolean;
    report: { verified: boolean; score: number; issues: string[]; warnings: string[]; checkedAt: string };
  }>('/api/brochure/verify', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function recommendDesignApi(categoryId: string, purpose: string) {
  return apiFetch<{
    success: boolean;
    recommended: Array<{ id: string; name: string; matchScore: number }>;
  }>('/api/brochure/recommend-design', {
    method: 'POST',
    body: JSON.stringify({ categoryId, purpose }),
  });
}

export async function signUpApi(name: string, email: string, password: string) {
  const res = await apiFetch<{ user: User; token: string }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
  storeAuthSession(res.user, res.token);
  return res.user;
}

export async function signInApi(email: string, password: string) {
  const res = await apiFetch<{ user: User; token: string }>('/api/auth/signin', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  storeAuthSession(res.user, res.token);
  return res.user;
}

export async function demoSignInApi() {
  const res = await apiFetch<{ user: User; token: string }>('/api/auth/demo', {
    method: 'POST',
  });
  storeAuthSession(res.user, res.token);
  return res.user;
}

export function getLocalBrochures(): SavedBrochure[] {
  try {
    const raw = localStorage.getItem(LOCAL_BROCHURES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function setLocalBrochures(items: SavedBrochure[]) {
  localStorage.setItem(LOCAL_BROCHURES_KEY, JSON.stringify(items));
}

export async function listBrochuresApi(): Promise<SavedBrochure[]> {
  try {
    const res = await apiFetch<{ brochures: SavedBrochure[] }>('/api/brochures');
    // Merge with local fallback items not yet on server
    const serverIds = new Set(res.brochures.map((b) => b.id));
    const localOnly = getLocalBrochures().filter((b) => !serverIds.has(b.id));
    return [...res.brochures, ...localOnly];
  } catch {
    return getLocalBrochures();
  }
}

export async function saveBrochureApi(payload: {
  id?: string;
  title: string;
  sourceUrl: string;
  category: string;
  purpose: string;
  pageCount: 1 | 2 | 3;
  templateId: string;
  data: BrochureContent;
  customization: BrochureCustomization;
}): Promise<SavedBrochure> {
  try {
    const method = payload.id && !payload.id.startsWith('local_') ? 'PUT' : 'POST';
    const path = method === 'PUT' ? `/api/brochures/${payload.id}` : '/api/brochures';
    let res: { brochure: SavedBrochure };
    try {
      res = await apiFetch<{ brochure: SavedBrochure }>(path, {
        method,
        body: JSON.stringify(payload),
      });
    } catch {
      // If PUT failed because brochure wasn't on server yet, POST as new
      res = await apiFetch<{ brochure: SavedBrochure }>('/api/brochures', {
        method: 'POST',
        body: JSON.stringify({ ...payload, id: undefined }),
      });
    }
    const existingLocal = getLocalBrochures().filter((b) => b.id !== res.brochure.id);
    setLocalBrochures([res.brochure, ...existingLocal]);
    return res.brochure;
  } catch {
    const now = new Date().toISOString();
    const fallback: SavedBrochure = {
      id: payload.id || `local_${crypto.randomUUID()}`,
      title: payload.title,
      sourceUrl: payload.sourceUrl,
      category: payload.category,
      purpose: payload.purpose,
      pageCount: payload.pageCount,
      templateId: payload.templateId,
      data: payload.data,
      customization: payload.customization,
      downloadCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    const existingLocal = getLocalBrochures().filter((b) => b.id !== fallback.id);
    setLocalBrochures([fallback, ...existingLocal]);
    return fallback;
  }
}

export async function deleteBrochureApi(id: string): Promise<void> {
  const remaining = getLocalBrochures().filter((b) => b.id !== id);
  setLocalBrochures(remaining);
  if (!id.startsWith('local_')) {
    await apiFetch(`/api/brochures/${id}`, { method: 'DELETE' }).catch(() => {});
  }
}

export async function recordDownloadApi(
  id: string,
  meta: { pageCount: number; templateId: string; title: string; sourceUrl: string }
): Promise<SavedBrochure | null> {
  const localDownloads = getLocalDownloads();
  localDownloads.unshift({
    id: `dl_${Date.now()}`,
    brochure_id: id,
    title: meta.title,
    source_url: meta.sourceUrl,
    format: 'pdf',
    page_count: meta.pageCount,
    template_id: meta.templateId,
    downloaded_at: new Date().toISOString(),
  });
  localStorage.setItem(LOCAL_DOWNLOADS_KEY, JSON.stringify(localDownloads.slice(0, 30)));

  if (!id.startsWith('local_')) {
    try {
      const res = await apiFetch<{ brochure: SavedBrochure }>(`/api/brochures/${id}/download`, {
        method: 'POST',
        body: JSON.stringify({
          format: 'pdf',
          pageCount: meta.pageCount,
          templateId: meta.templateId,
        }),
      });
      return res.brochure;
    } catch {
      return null;
    }
  }
  return null;
}

function getLocalDownloads(): DownloadRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_DOWNLOADS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function listDownloadHistoryApi(): Promise<DownloadRecord[]> {
  try {
    const res = await apiFetch<{ history: DownloadRecord[] }>('/api/brochures/history/downloads');
    return res.history;
  } catch {
    return getLocalDownloads();
  }
}

export async function exportPdfApi(params: {
  pagesHtml: string;
  cssText: string;
  pageCount: 1 | 2 | 3;
  pageSize: 'A4' | 'Letter' | 'Legal' | 'A5';
  fileName: string;
}): Promise<{ blob: Blob; exportedPageCount: number }> {
  const token = getStoredToken();
  const res = await fetch('/api/brochure/export-pdf', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    let errMsg = `PDF export failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) errMsg = body.error;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }
  const exportedPageCount = Number(res.headers.get('X-Brochure-Page-Count') || params.pageCount);
  const blob = await res.blob();
  return { blob, exportedPageCount };
}

export function getProxiedImageUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  if (rawUrl.startsWith('data:') || rawUrl.startsWith('/api/image-proxy')) return rawUrl;
  return `/api/image-proxy?url=${encodeURIComponent(rawUrl)}`;
}
