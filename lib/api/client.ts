// The backend mounts every route under /api/v1 (server.ts) and defaults to
// port 4000 (config/env.ts) — this fallback must match both, or every single
// request 404s regardless of how correct its path is.
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

// The access token only ever lives in memory (never localStorage) — it's
// short-lived and re-derived from the refresh token on every page load.
let accessToken: string | null = null;
let tokenRefreshPromise: Promise<string | null> | null = null;

const REFRESH_TOKEN_KEY = 'buildTheProof.refreshToken';

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

export function setRefreshToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(REFRESH_TOKEN_KEY, token);
  else window.localStorage.removeItem(REFRESH_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(REFRESH_TOKEN_KEY);
}

export async function refreshAccessToken(): Promise<string | null> {
  if (tokenRefreshPromise) return tokenRefreshPromise;

  tokenRefreshPromise = (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      setAccessToken(null);
      return null;
    }
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        setAccessToken(null);
        setRefreshToken(null);
        return null;
      }
      const data = await res.json();
      setAccessToken(data.data.accessToken);
      // The backend rotates refresh tokens on every use — the old one is now
      // revoked, so failing to persist the new one would make the *next*
      // refresh look like theft (reuse detection) and log the user out.
      if (data.data.refreshToken) setRefreshToken(data.data.refreshToken);
      return data.data.accessToken;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      tokenRefreshPromise = null;
    }
  })();

  return tokenRefreshPromise;
}

export async function logout(): Promise<void> {
  // /auth/logout requires a valid access token AND the refresh token to
  // revoke in its body — capture both before clearing local state.
  const currentAccessToken = accessToken;
  const refreshToken = getRefreshToken();
  setAccessToken(null);
  setRefreshToken(null);
  if (!refreshToken || !currentAccessToken) return;
  try {
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${currentAccessToken}`,
      },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    // Best-effort — tokens are already cleared client-side either way.
  }
}

export async function apiClient(endpoint: string, options: RequestInit = {}) {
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
    });

    if (res.status === 401 && accessToken) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        headers.set('Authorization', `Bearer ${newToken}`);
        return fetch(`${API_URL}${endpoint}`, { ...options, headers });
      }
    }
    return res;
  };

  const response = await doFetch();

  const contentType = response.headers.get('Content-Type');
  const isJson = contentType && contentType.includes('application/json');

  if (!response.ok) {
    const errorBody = isJson ? await response.json() : await response.text();
    throw new ApiError(response.status, 'API Request failed', errorBody);
  }

  if (response.status === 204) {
    return null;
  }

  return isJson ? response.json() : response.text();
}
