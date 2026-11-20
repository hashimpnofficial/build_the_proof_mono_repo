import { Router } from 'express';
import { z } from 'zod';
import { ok } from '@/lib/response.js';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { createRateLimiter } from '@/middleware/rate-limit.js';
import { validate } from '@/middleware/validate.js';
import type { GithubService } from './github.service.js';
import { safeReturnTo, verifyState } from './github.service.js';

const connectQuery = z.object({ returnTo: z.string().max(500).optional() });
const callbackQuery = z.object({ code: z.string().min(1).max(500).optional(), state: z.string().min(1).max(2000).optional(), error: z.string().max(100).optional() });
const reposQuery = z.object({ q: z.string().max(100).default(''), page: z.coerce.number().int().min(1).max(20).default(1) });
// GitHub login and repository names: letters, digits, dot, dash and underscore.
const repoParams = z.object({ owner: z.string().regex(/^[A-Za-z0-9-_.]{1,100}$/), repo: z.string().regex(/^[A-Za-z0-9-_.]{1,100}$/) });

export function createGithubRoutes(service: GithubService, stateKey: string) {
  const router = Router();
  const limiter = createRateLimiter({ windowMs: 60_000, limit: 30 });

  // The browser comes back from github.com with no Authorization header, so this route is public:
  // the signed `state` created by /connect is what ties the grant to the right person.
  router.get('/callback', limiter, validate({ query: callbackQuery }), async (req, res) => {
    const { code, state, error } = req.query as z.infer<typeof callbackQuery>;
    let returnTo: string | undefined;
    try { returnTo = state ? verifyState(stateKey, state).returnTo : undefined; } catch { returnTo = undefined; }
    if (error || !code || !state || !returnTo) { res.redirect(302, service.failureRedirect(returnTo)); return; }
    try {
      res.redirect(302, (await service.completeConnect(code, state)).redirectTo);
    } catch {
      res.redirect(302, service.failureRedirect(safeReturnTo(returnTo)));
    }
  });

  router.use(requireAuth, requirePlatformRole('BUILDER'));

  router.get('/status', async (req, res) => { res.json(ok(await service.status(req.auth!.userId))); });
  router.get('/connect', validate({ query: connectQuery }), (req, res) => {
    res.json(ok(service.startConnect(req.auth!.userId, (req.query as z.infer<typeof connectQuery>).returnTo)));
  });
  router.delete('/connection', async (req, res) => { await service.disconnect(req.auth!.userId); res.status(204).end(); });
  router.get('/repos', limiter, validate({ query: reposQuery }), async (req, res) => {
    res.json(ok(await service.listRepos(req.auth!.userId, req.query as unknown as z.infer<typeof reposQuery>)));
  });
  router.post('/repos/:owner/:repo/import', limiter, validate({ params: repoParams }), async (req, res) => {
    const { owner, repo } = req.params as z.infer<typeof repoParams>;
    res.json(ok(await service.importRepo(req.auth!.userId, owner, repo)));
  });
  return router;
}
