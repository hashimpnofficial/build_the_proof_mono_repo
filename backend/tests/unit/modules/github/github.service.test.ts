import { describe, expect, it, vi } from 'vitest';
import { createGithubClient } from '@/modules/github/github.client.js';
import { safeReturnTo, signState, verifyState, DEFAULT_RETURN_TO } from '@/modules/github/github.service.js';

const KEY = 'k'.repeat(40);

describe('safeReturnTo', () => {
  it('keeps paths inside the builder app and rejects everything else', () => {
    expect(safeReturnTo('/user/proofs/new?source=github')).toBe('/user/proofs/new?source=github');
    for (const bad of ['https://evil.example', '//evil.example', '/company/dashboard', '/user\\evil', '/user\r\nSet-Cookie: x', '', undefined, null]) {
      expect(safeReturnTo(bad as string | undefined)).toBe(DEFAULT_RETURN_TO);
    }
  });
});

describe('OAuth state', () => {
  it('round-trips the user and return path', () => {
    const state = signState(KEY, { userId: 'u1', returnTo: '/user/settings' });
    expect(verifyState(KEY, state)).toEqual({ userId: 'u1', returnTo: '/user/settings' });
  });
  it('rejects tampering, another key, garbage and expiry', () => {
    const state = signState(KEY, { userId: 'u1', returnTo: '/user/settings' });
    const [body, sig] = state.split('.');
    const forged = Buffer.from(JSON.stringify({ u: 'victim', r: '/user', n: 'x', e: Date.now() + 1e6 })).toString('base64url');
    expect(() => verifyState(KEY, `${forged}.${sig}`)).toThrow();
    expect(() => verifyState(KEY, `${body}.AAAA`)).toThrow();
    expect(() => verifyState('z'.repeat(40), state)).toThrow();
    expect(() => verifyState(KEY, 'garbage')).toThrow();
    expect(() => verifyState(KEY, state, Date.now() + 11 * 60 * 1000)).toThrow();
  });
  it('neutralises a hostile return path even inside a validly signed state', () => {
    const state = signState(KEY, { userId: 'u1', returnTo: 'https://evil.example' });
    expect(verifyState(KEY, state).returnTo).toBe(DEFAULT_RETURN_TO);
  });
});

function client(responses: Array<{ status?: number; body?: unknown; headers?: Record<string, string> } | Error>) {
  const fetchImpl = vi.fn(async () => {
    const next = responses.shift();
    if (!next) throw new Error('unexpected request');
    if (next instanceof Error) throw next;
    const raw = typeof next.body === 'string';
    return new Response(raw ? (next.body as string) : JSON.stringify(next.body ?? {}), { status: next.status ?? 200, headers: next.headers ?? {} });
  });
  return { fetchImpl, api: createGithubClient({ clientId: 'id', clientSecret: 'secret', apiUrl: 'https://api.test', oauthUrl: 'https://gh.test', fetchImpl: fetchImpl as unknown as typeof fetch }) };
}

describe('github client', () => {
  it('builds the authorize URL with the repo scope and our state', () => {
    const url = new URL(client([]).api.authorizeUrl('STATE', 'https://api.test/cb'));
    expect(url.origin + url.pathname).toBe('https://gh.test/login/oauth/authorize');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ client_id: 'id', state: 'STATE', redirect_uri: 'https://api.test/cb', scope: 'repo read:user' });
  });
  it('reports a missing configuration', () => {
    const unconfigured = createGithubClient({ apiUrl: 'https://a', oauthUrl: 'https://b' });
    expect(unconfigured.isConfigured()).toBe(false);
    expect(() => unconfigured.authorizeUrl('s', 'r')).toThrow(expect.objectContaining({ code: 'GITHUB_NOT_CONFIGURED' }));
  });
  it('exchanges a code and treats an error body as an invalid link', async () => {
    const good = client([{ body: { access_token: 'tok', scope: 'repo,read:user' } }]);
    await expect(good.api.exchangeCode('c', 'r')).resolves.toEqual({ accessToken: 'tok', scopes: 'repo,read:user' });
    const [url, init] = good.fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://gh.test/login/oauth/access_token');
    expect(JSON.parse(init.body as string)).toMatchObject({ client_id: 'id', client_secret: 'secret', code: 'c' });
    await expect(client([{ body: { error: 'bad_verification_code' } }]).api.exchangeCode('c', 'r')).rejects.toMatchObject({ code: 'GITHUB_STATE_INVALID' });
  });
  it('maps GitHub failures to our error codes', async () => {
    await expect(client([{ status: 401 }]).api.getUser('t')).rejects.toMatchObject({ code: 'GITHUB_RECONNECT_REQUIRED' });
    await expect(client([{ status: 404 }]).api.getRepo('t', 'o', 'r')).rejects.toMatchObject({ code: 'GITHUB_REPO_NOT_FOUND' });
    await expect(client([{ status: 403, headers: { 'x-ratelimit-remaining': '0' } }]).api.getUser('t')).rejects.toMatchObject({ code: 'GITHUB_RATE_LIMITED' });
    await expect(client([{ status: 429 }]).api.getUser('t')).rejects.toMatchObject({ code: 'GITHUB_RATE_LIMITED' });
    await expect(client([{ status: 502 }]).api.getUser('t')).rejects.toMatchObject({ code: 'GITHUB_UNAVAILABLE' });
    await expect(client([new Error('network down')]).api.getUser('t')).rejects.toMatchObject({ code: 'GITHUB_UNAVAILABLE' });
  });
  it('treats optional resources as absent rather than failing the import', async () => {
    const { api } = client([{ status: 404 }, { status: 404 }, { status: 403 }, { status: 404 }]);
    await expect(api.getReadme('t', 'o', 'r')).resolves.toBeNull();
    await expect(api.getLanguages('t', 'o', 'r')).resolves.toEqual({});
    await expect(api.getContributors('t', 'o', 'r')).resolves.toBeNull();
    await expect(api.listRootFiles('t', 'o', 'r')).resolves.toEqual([]);
  });
  it('reads the readme as raw text and sends the bearer token', async () => {
    const { api, fetchImpl } = client([{ body: '# Hello' }]);
    await expect(api.getReadme('tok', 'o', 'r')).resolves.toBe('# Hello');
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect((init.headers as Record<string, string>).Accept).toContain('raw');
  });
  it('escapes owner and repo names in the path', async () => {
    const { api, fetchImpl } = client([{ body: {} }]);
    await api.getRepo('t', 'o/../x', 'r?y');
    const [url] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.test/repos/o%2F..%2Fx/r%3Fy');
  });
});
