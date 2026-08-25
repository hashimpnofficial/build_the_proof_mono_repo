import { Router } from 'express';
import { requireAuth, requireCompanyRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { companyIdParam } from './company.schema.js';
import * as s from './company-member.schema.js';
import type { CompanyMemberController } from './company-member.controller.js';

// Mounted under /companies/:companyId/members with mergeParams: true — see
// company-office.routes.ts for the identical rationale. transfer-ownership is
// a sibling path (/companies/:companyId/transfer-ownership, not nested under
// /members) and is wired directly in company.routes.ts instead.
export function createCompanyMemberRoutes(controller: CompanyMemberController): Router {
  const router = Router({ mergeParams: true });

  router.get(
    '/',
    requireAuth,
    requireCompanyRole('VIEWER'),
    validate({ params: companyIdParam, query: s.listMembersQuery }),
    controller.listMembers,
  );

  router.patch(
    '/:memberId',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: s.memberIdParam, body: s.updateMemberRoleBody }),
    controller.updateMemberRole,
  );

  router.delete(
    '/:memberId',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: s.memberIdParam }),
    controller.removeMember,
  );

  return router;
}
