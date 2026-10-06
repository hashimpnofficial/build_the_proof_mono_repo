import { Router } from 'express';
import { optionalAuth, requireAuth } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import * as s from './company-invite.schema.js';
import type { CompanyInviteController } from './company-invite.controller.js';

// Mounted with no path prefix (like skill.routes.ts) — these two endpoints are
// not company-scoped: the invite token itself carries the company, and a
// forwarded token is a bearer credential, not something a URL should require
// the recipient to already know a companyId for.
export function createInviteRoutes(controller: CompanyInviteController): Router {
  const router = Router();

  // optionalAuth is a no-op here — documents "anonymous or authenticated, both
  // fine" rather than changing behavior (middleware/authorize.ts).
  router.get('/invites/:token', optionalAuth, validate({ params: s.tokenParam }), controller.previewInvite);

  router.post('/invites/accept', requireAuth, validate({ body: s.acceptInviteBody }), controller.acceptInvite);

  return router;
}
