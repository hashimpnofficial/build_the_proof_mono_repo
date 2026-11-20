import { BadRequestError, ConflictError, NotFoundError, RateLimitError, ServiceUnavailableError } from '@/lib/errors.js';

export interface GithubClientConfig {
  clientId?: string | undefined;
  clientSecret?: string | undefined;
  apiUrl: string;
  oauthUrl: string;
  /** Injectable so tests never touch the network. */
  fetchImpl?: typeof fetch;
}

export interface GithubUser { id: number; login: string; avatar_url: string | null }
export interface GithubRepoSummary {
  id: number; name: string; full_name: string; private: boolean; description: string | null; language: string | null;
  pushed_at: string; fork: boolean; stargazers_count: number; html_url: string;
}
export interface GithubRepo extends GithubRepoSummary { homepage: string | null; topics?: string[]; created_at: string; owner: { login: string } }

const base = (url: string) => url.replace(/\/$/, '');
const REQUEST_TIMEOUT_MS = 10_000;

export function createGithubClient(config: GithubClientConfig) {
  const doFetch = config.fetchImpl ?? fetch;
  const api = base(config.apiUrl);
  const oauth = base(config.oauthUrl);

  const requireConfigured = () => {
    if (!config.clientId || !config.clientSecret) throw new ServiceUnavailableError('GITHUB_NOT_CONFIGURED');
    return { clientId: config.clientId, clientSecret: config.clientSecret };
  };

  async function send(url: string, init: RequestInit): Promise<Response> {
    try {
      return await doFetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch {
      throw new ServiceUnavailableError('GITHUB_UNAVAILABLE');
    }
  }

  /** Maps GitHub's failure modes to our own error codes. `null` is returned for a 404 when `allowMissing`. */
  async function call<T>(token: string, path: string, opts: { allowMissing?: boolean; accept?: string } = {}): Promise<T | null> {
    const response = await send(`${api}${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: opts.accept ?? 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'build-the-proof' },
    });
    if (response.ok) return (opts.accept?.includes('raw') ? await response.text() : await response.json()) as T;
    if (response.status === 401) throw new ConflictError('GITHUB_RECONNECT_REQUIRED');
    if (response.status === 404 || response.status === 451) {
      if (opts.allowMissing) return null;
      throw new NotFoundError('GITHUB_REPO_NOT_FOUND');
    }
    if (response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) throw new RateLimitError('GITHUB_RATE_LIMITED');
    if (response.status === 403) {
      if (opts.allowMissing) return null; // e.g. contributors list for a very large repository
      throw new NotFoundError('GITHUB_REPO_NOT_FOUND');
    }
    throw new ServiceUnavailableError('GITHUB_UNAVAILABLE');
  }

  return {
    isConfigured: () => Boolean(config.clientId && config.clientSecret),

    authorizeUrl(state: string, redirectUri: string): string {
      const { clientId } = requireConfigured();
      const url = new URL(`${oauth}/login/oauth/authorize`);
      url.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, scope: 'repo read:user', state, allow_signup: 'false' }).toString();
      return url.toString();
    },

    async exchangeCode(code: string, redirectUri: string): Promise<{ accessToken: string; scopes: string }> {
      const { clientId, clientSecret } = requireConfigured();
      const response = await send(`${oauth}/login/oauth/access_token`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'build-the-proof' },
        body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri }),
      });
      if (!response.ok) throw new ServiceUnavailableError('GITHUB_UNAVAILABLE');
      const body = await response.json() as { access_token?: string; scope?: string; error?: string };
      // A bad or already-used code comes back as 200 with an error field.
      if (!body.access_token) throw new BadRequestError('GITHUB_STATE_INVALID');
      return { accessToken: body.access_token, scopes: body.scope ?? '' };
    },

    async getUser(token: string): Promise<GithubUser> {
      return (await call<GithubUser>(token, '/user'))!;
    },

    async listRepos(token: string, page: number): Promise<GithubRepoSummary[]> {
      const query = new URLSearchParams({ sort: 'pushed', per_page: '100', page: String(page), affiliation: 'owner,collaborator,organization_member' });
      return (await call<GithubRepoSummary[]>(token, `/user/repos?${query}`))!;
    },

    async getRepo(token: string, owner: string, repo: string): Promise<GithubRepo> {
      return (await call<GithubRepo>(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`))!;
    },

    async getLanguages(token: string, owner: string, repo: string): Promise<Record<string, number>> {
      return (await call<Record<string, number>>(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/languages`, { allowMissing: true })) ?? {};
    },

    async getReadme(token: string, owner: string, repo: string): Promise<string | null> {
      return call<string>(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`, { allowMissing: true, accept: 'application/vnd.github.raw+json' });
    },

    async getContributors(token: string, owner: string, repo: string): Promise<{ login: string; contributions: number }[] | null> {
      return call(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contributors?per_page=100`, { allowMissing: true });
    },

    /** Names of the files and folders at the repository root, so only manifests that exist are fetched. */
    async listRootFiles(token: string, owner: string, repo: string): Promise<string[]> {
      const entries = await call<{ name: string; type: string }[]>(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents`, { allowMissing: true });
      return Array.isArray(entries) ? entries.filter(e => e.type === 'file').map(e => e.name) : [];
    },

    async getFile(token: string, owner: string, repo: string, path: string): Promise<string | null> {
      const text = await call<string>(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path.split('/').map(encodeURIComponent).join('/')}`, { allowMissing: true, accept: 'application/vnd.github.raw+json' });
      // Manifests beyond a sensible size are not worth parsing for tool names.
      return typeof text === 'string' && text.length <= 200_000 ? text : null;
    },

    /** Best effort: a failed revoke must not stop the person disconnecting. */
    async revokeGrant(token: string): Promise<void> {
      if (!config.clientId || !config.clientSecret) return;
      const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');
      await send(`${api}/applications/${encodeURIComponent(config.clientId)}/grant`, {
        method: 'DELETE',
        headers: { Authorization: `Basic ${basic}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'build-the-proof' },
        body: JSON.stringify({ access_token: token }),
      }).catch(() => undefined);
    },
  };
}

export type GithubClient = ReturnType<typeof createGithubClient>;
