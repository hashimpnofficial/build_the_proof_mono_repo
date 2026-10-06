import { Router } from 'express';
import { requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import * as s from './admin-company.schema.js';
import type { AdminCompanyController } from './admin-company.controller.js';

import { createAdminCompanyVerificationRoutes } from './company-verification.routes.js';
import type { CompanyVerificationController } from './company-verification.controller.js';

// Mounted with no path prefix (like skill.routes.ts / invite.routes.ts),
// defining its own absolute /admin/companies path — platform ADMIN only, no
// company role reaches this (api/company.md §7: "a self-verifiable status
// carries no signal").
export function createAdminCompanyRoutes(
  controller: AdminCompanyController,
  verificationController: CompanyVerificationController
): Router {
  const router = Router();

  router.get(
    '/admin/companies',
    requirePlatformRole('ADMIN'),
    validate({ query: s.listAdminCompaniesQuery }),
    controller.listCompanies,
  );

  router.use(
    '/admin/companies/:companyId/verification',
    requirePlatformRole('ADMIN'),
    createAdminCompanyVerificationRoutes(verificationController)
  );

  return router;
}
