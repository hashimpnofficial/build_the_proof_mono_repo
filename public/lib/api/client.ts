// The backend mounts every route under /api/v1 (server.ts) and defaults to
// port 4000 (config/env.ts). Only anonymous-accessible endpoints are called
// from this app (the public proof directory and public builder portfolios,
// tickets 207/211) — there is no login flow here, so no token handling.
// Local development falls back to the dev API; a production build must be given the real URL.
const API_URL = process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:4000/api/v1');
if (!API_URL) throw new Error('NEXT_PUBLIC_API_URL must be set when building for production.');

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function publicApiClient(endpoint: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  let response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (endpoint === '/auth/refresh') {
    for (let retry = 0; response.status === 409 && retry < 3; retry++) {
      const body = await response.clone().json();
      if (body.error?.code !== 'REFRESH_IN_PROGRESS') break;
      await new Promise(resolve => setTimeout(resolve, 1000));
      response = await fetch(`${API_URL}${endpoint}`, {...options, headers, credentials: 'include'});
    }
  }

  const contentType = response.headers.get('Content-Type');
  const isJson = contentType && contentType.includes('application/json');

  if (!response.ok) {
    const errorBody = isJson ? await response.json() : await response.text();
    throw new ApiError(response.status, 'API request failed', errorBody);
  }

  if (response.status === 204) return null;
  return isJson ? response.json() : response.text();
}
