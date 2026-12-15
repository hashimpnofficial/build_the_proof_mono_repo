// The backend mounts every route under /api/v1 (server.ts) and defaults to
// port 4000 (config/env.ts) — this fallback must match both, or every single
// request 404s regardless of how correct its path is.
// Local development falls back to the dev API; a production build must be given the real URL.
const API_URL = process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:4000/api/v1');
if (!API_URL) throw new Error('NEXT_PUBLIC_API_URL must be set when building for production.');

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * The API's `error.message` is a generic line per code ("The request contains invalid fields.");
 * the actionable reason, when there is one, is in `details.message` or `details.failures`.
 */
export function specificReason(details: unknown): string | undefined {
  if (!details || typeof details !== 'object') return undefined;
  const { message, failures } = details as { message?: unknown; failures?: unknown };
  if (typeof message === 'string' && message.trim()) return message;
  if (Array.isArray(failures) && failures.length && failures.every(f => typeof f === 'string')) return failures.join('. ') + '.';
  return undefined;
}

// The access token only ever lives in memory (never localStorage) — it's
// short-lived and re-derived from the refresh token on every page load.
let accessToken: string | null = null;
let tokenRefreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (token) loggingOut = false;
}

export function getAccessToken(): string | null {
  return accessToken;
}

// Cookies remain HttpOnly. A generation change cancels in-flight restoration.
let sessionGeneration = 0;
let loggingOut = false;
export function setRefreshToken(_token: string | null) { void _token; }
export function getRefreshToken(): string { return 'cookie-managed'; }

export async function refreshAccessToken(): Promise<string | null> {
  if (loggingOut) return null;
  if (tokenRefreshPromise) return tokenRefreshPromise;
  const generation = sessionGeneration;
  const pending = (async () => {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (generation !== sessionGeneration) return null;
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST', headers: {'Content-Type': 'application/json'}, credentials: 'include', keepalive: true, body: '{}',
      });
      if (generation !== sessionGeneration) return null;
      if (res.status === 409) {
        const body = await res.json();
        if (body.error?.code === 'REFRESH_IN_PROGRESS' && attempt < 3) {
          await new Promise(resolve => setTimeout(resolve, 1000));
          continue;
        }
      }
      if (!res.ok) {
        setAccessToken(null);
        if (res.status === 401) return null;
        throw new ApiError(res.status, 'Could not restore your session. Please try again.');
      }
      const data = await res.json();
      if (generation !== sessionGeneration) return null;
      setAccessToken(data.data.accessToken);
      return data.data.accessToken as string;
    }
    return null;
  })();
  tokenRefreshPromise = pending;
  try { return await pending; }
  finally { if (tokenRefreshPromise === pending) tokenRefreshPromise = null; }
}

export async function logout(): Promise<void> {
  loggingOut = true;
  sessionGeneration++;
  taxonomyCache.clear();
  setAccessToken(null);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('session-ended'));
  try { await tokenRefreshPromise; } catch { /* Logout still proceeds. */ }
  try {
    const response = await fetch(`${API_URL}/auth/logout`, {
      method: 'POST', headers: {'Content-Type': 'application/json'}, credentials: 'include', keepalive: true, body: '{}',
    });
    if (!response.ok) throw new ApiError(response.status, 'Sign out failed. Please retry.');
  } catch (error) {
    throw error instanceof ApiError ? error : new Error('Sign out failed. Check your connection and retry.');
  }
}

async function requestApi(endpoint: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const doFetch = async () => {
    const res = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers,
      credentials: 'include',
    });

    if (res.status === 401 && accessToken) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        headers.set('Authorization', `Bearer ${newToken}`);
        return fetch(`${API_URL}${endpoint}`, { ...options, headers, credentials: 'include' });
      }
    }
    return res;
  };

  const response = await doFetch();

  const contentType = response.headers.get('Content-Type');
  const isJson = contentType && contentType.includes('application/json');

  if (!response.ok) {
    const errorBody = isJson ? await response.json() : await response.text();
    const errorMessage = specificReason(errorBody?.error?.details) || errorBody?.error?.message || 'API Request failed';
    throw new ApiError(response.status, errorMessage, errorBody);
  }

  if (response.status === 204) {
    return null;
  }

  return isJson ? response.json() : response.text();
}

const taxonomyCache = new Map<string, {expires: number; value: unknown}>();
export async function apiClient(endpoint: string, options: RequestInit = {}) {
  const cacheable = (!options.method || options.method === 'GET') && /^\/(skills|skill-categories)(\?|$)/.test(endpoint);
  const cached = cacheable ? taxonomyCache.get(endpoint) : undefined;
  if (cached && cached.expires > Date.now()) return cached.value as Awaited<ReturnType<typeof requestApi>>;
  const generation = sessionGeneration;
  const result = await requestApi(endpoint, options);
  // A skill or field was just added: every cached taxonomy page is now stale.
  if (!cacheable && /^\/(skills|skill-categories)(\?|$)/.test(endpoint)) taxonomyCache.clear();
  if (cacheable && generation === sessionGeneration) taxonomyCache.set(endpoint, {expires: Date.now()+300000, value: result});
  return result;
}
