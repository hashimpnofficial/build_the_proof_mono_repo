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

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

// Refresh tokens are stored in HttpOnly cookies by the backend.
export function setRefreshToken(_token: string | null) {
  void _token;
  // No-op: handled by backend cookies
}

export function getRefreshToken(): string | null {
  // We cannot read HttpOnly cookies, so we return a dummy value
  // to let the refresh logic attempt the request.
  return 'cookie-managed';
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
        credentials: 'include',
      });
      if (!res.ok) {
        setAccessToken(null);
        return null;
      }
      const data = await res.json();
      setAccessToken(data.data.accessToken);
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
      credentials: 'include',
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
    const errorMessage = errorBody?.error?.message || 'API Request failed';
    throw new ApiError(response.status, errorMessage, errorBody);
  }

  if (response.status === 204) {
    return null;
  }

  return isJson ? response.json() : response.text();
}
