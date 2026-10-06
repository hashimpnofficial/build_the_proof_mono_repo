import { Router, type RequestHandler } from 'express';
import { requireAuth, requireCompanyRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { createInviteRateLimiter } from '@/middleware/rate-limit.js';
import { companyIdParam } from './company.schema.js';
import * as s from './company-invite.schema.js';
import type { CompanyInviteController } from './company-invite.controller.js';

export interface CompanyInviteRateLimiters {
  create?: RequestHandler;
}

// Mounted under /companies/:companyId/invites with mergeParams: true — see
// company-office.routes.ts for the identical rationale. The public token
// preview/accept pair lives in invite.routes.ts instead (no :companyId).
export function createCompanyInviteRoutes(
  controller: CompanyInviteController,
  rateLimiters: CompanyInviteRateLimiters = {},
): Router {
  const router = Router({ mergeParams: true });

  router.post(
    '/',
    rateLimiters.create ?? createInviteRateLimiter(),
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: companyIdParam, body: s.createInviteBody }),
    controller.createInvite,
  );

  router.get(
    '/',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: companyIdParam }),
    controller.listInvites,
  );

  router.delete(
    '/:inviteId',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: s.inviteIdParam }),
    controller.revokeInvite,
  );

  return router;
}
