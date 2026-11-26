import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { prisma } from '@/lib/prisma.js';
import { BadRequestError, ConflictError, ServiceUnavailableError } from '@/lib/errors.js';
import { decryptSecret, encryptSecret } from '@/lib/totp.js';
import type { GithubClient } from './github.client.js';
import { buildDraft, matchSkills, toolsFromFacts, type RepoFacts } from './extract.js';
import { MANIFEST_FILES } from './tech-map.js';

export interface GithubServiceDeps {
  client: GithubClient;
  /** Signs the OAuth `state`. */
  stateKey: string;
  /** Encrypts stored access tokens. */
  tokenKey: string;
  callbackUrl: string;
  builderAppUrl: string;
}

export const DEFAULT_RETURN_TO = '/user/proofs/new?source=github';
const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_MANIFESTS = 6;

/** Only paths inside the builder app are honoured, so the callback can never be an open redirect. */
export function safeReturnTo(value: string | undefined | null): string {
  if (!value || !value.startsWith('/user') || value.startsWith('//') || value.includes('\\') || /[\r\n]/.test(value)) return DEFAULT_RETURN_TO;
  return value;
}

const b64 = (buf: Buffer) => buf.toString('base64url');

export function signState(key: string, payload: { userId: string; returnTo: string }, now = Date.now()): string {
  const body = b64(Buffer.from(JSON.stringify({ u: payload.userId, r: payload.returnTo, n: b64(randomBytes(9)), e: now + STATE_TTL_MS })));
  return `${body}.${b64(createHmac('sha256', key).update(body).digest())}`;
}

export function verifyState(key: string, state: string, now = Date.now()): { userId: string; returnTo: string } {
  const [body, signature] = state.split('.');
  if (!body || !signature) throw new BadRequestError('GITHUB_STATE_INVALID');
  const expected = createHmac('sha256', key).update(body).digest();
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new BadRequestError('GITHUB_STATE_INVALID');
  let parsed: { u?: unknown; r?: unknown; e?: unknown };
  try { parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { throw new BadRequestError('GITHUB_STATE_INVALID'); }
  if (typeof parsed.u !== 'string' || typeof parsed.r !== 'string' || typeof parsed.e !== 'number' || parsed.e < now) throw new BadRequestError('GITHUB_STATE_INVALID');
  return { userId: parsed.u, returnTo: safeReturnTo(parsed.r) };
}

export function createGithubService(deps: GithubServiceDeps) {
  const { client } = deps;

  async function connection(userId: string) {
    const row = await prisma.githubConnection.findUnique({ where: { userId } });
    if (!row) throw new ConflictError('GITHUB_NOT_CONNECTED');
    return row;
  }

  /** Runs a GitHub call with the stored token; a token GitHub rejects means the grant is gone. */
  async function withToken<T>(userId: string, run: (token: string, login: string) => Promise<T>): Promise<T> {
    if (!client.isConfigured()) throw new ServiceUnavailableError('GITHUB_NOT_CONFIGURED');
    const row = await connection(userId);
    let token: string;
    try { token = decryptSecret(row.accessTokenEnc, deps.tokenKey); } catch {
      await prisma.githubConnection.deleteMany({ where: { userId } });
      throw new ConflictError('GITHUB_RECONNECT_REQUIRED');
    }
    try {
      return await run(token, row.login);
    } catch (error) {
      if (error instanceof ConflictError && error.code === 'GITHUB_RECONNECT_REQUIRED') await prisma.githubConnection.deleteMany({ where: { userId } });
      throw error;
    }
  }

  return {
    isConfigured: () => client.isConfigured(),

    startConnect(userId: string, returnTo: string | undefined) {
      const state = signState(deps.stateKey, { userId, returnTo: safeReturnTo(returnTo) });
      return { url: client.authorizeUrl(state, deps.callbackUrl) };
    },

    /** Finishes the browser round-trip. Returns where to send the person next. */
    async completeConnect(code: string, state: string): Promise<{ redirectTo: string }> {
      const { userId, returnTo } = verifyState(deps.stateKey, state);
      const { accessToken, scopes } = await client.exchangeCode(code, deps.callbackUrl);
      const user = await client.getUser(accessToken);
      const data = { githubUserId: String(user.id), login: user.login, avatarUrl: user.avatar_url, accessTokenEnc: encryptSecret(accessToken, deps.tokenKey), scopes };
      await prisma.githubConnection.upsert({ where: { userId }, create: { userId, ...data }, update: data });
      const target = new URL(returnTo, deps.builderAppUrl);
      target.searchParams.set('github', 'connected');
      return { redirectTo: target.toString() };
    },

    failureRedirect(returnTo: string | undefined): string {
      const target = new URL(safeReturnTo(returnTo), deps.builderAppUrl);
      target.searchParams.set('github', 'error');
      return target.toString();
    },

    async status(userId: string) {
      const row = await prisma.githubConnection.findUnique({ where: { userId } });
      return { configured: client.isConfigured(), connected: Boolean(row), login: row?.login ?? null, avatarUrl: row?.avatarUrl ?? null };
    },

    async disconnect(userId: string) {
      const row = await prisma.githubConnection.findUnique({ where: { userId } });
      if (!row) return;
      try { await client.revokeGrant(decryptSecret(row.accessTokenEnc, deps.tokenKey)); } catch { /* revoke is best effort */ }
      await prisma.githubConnection.deleteMany({ where: { userId } });
    },

    async listRepos(userId: string, query: { q: string; page: number }) {
      return withToken(userId, async token => {
        const repos = await client.listRepos(token, query.page);
        const needle = query.q.trim().toLowerCase();
        const filtered = needle ? repos.filter(r => r.full_name.toLowerCase().includes(needle) || (r.description ?? '').toLowerCase().includes(needle)) : repos;
        return {
          repos: filtered.map(r => ({ fullName: r.full_name, name: r.name, private: r.private, description: r.description, language: r.language, pushedAt: r.pushed_at, fork: r.fork, stars: r.stargazers_count })),
          hasMore: repos.length === 100,
        };
      });
    },

    async importRepo(userId: string, owner: string, repoName: string) {
      return withToken(userId, async (token, viewerLogin) => {
        const repo = await client.getRepo(token, owner, repoName);
        const [languages, readme, contributors, rootFiles] = await Promise.all([
          client.getLanguages(token, owner, repoName),
          client.getReadme(token, owner, repoName),
          client.getContributors(token, owner, repoName),
          client.listRootFiles(token, owner, repoName),
        ]);
        const wanted = MANIFEST_FILES.filter(f => rootFiles.includes(f)).slice(0, MAX_MANIFESTS);
        const manifests = (await Promise.all(wanted.map(async path => ({ path, content: await client.getFile(token, owner, repoName, path) }))))
          .flatMap(m => (m.content === null ? [] : [{ path: m.path, content: m.content }]));

        const facts: RepoFacts = {
          name: repo.name, fullName: repo.full_name, description: repo.description, htmlUrl: repo.html_url, homepage: repo.homepage || null,
          topics: repo.topics ?? [], createdAt: repo.created_at, pushedAt: repo.pushed_at, languages, readme, manifests, contributors, viewerLogin,
        };
        const catalogue = await prisma.skill.findMany({ where: { isActive: true, category: { isActive: true } }, select: { id: true, name: true, slug: true, categoryId: true } });
        const names = [...toolsFromFacts(facts), ...facts.topics, ...(repo.language ? [repo.language] : [])];
        const { draft, missing } = buildDraft(facts, matchSkills(names, catalogue));
        return {
          draft, missing,
          repo: { fullName: repo.full_name, private: repo.private, url: repo.html_url },
          sources: { readme: Boolean(readme), manifests: manifests.map(m => m.path), contributors: Boolean(contributors) },
        };
      });
    },
  };
}

export type GithubService = ReturnType<typeof createGithubService>;
