import { Router } from 'express';
import { requireAuth, requireCompanyRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { companyIdParam } from './company.schema.js';
import * as s from './company-office.schema.js';
import type { CompanyOfficeController } from './company-office.controller.js';

// Mounted under /companies/:companyId/offices with mergeParams: true, so
// :companyId (matched by the parent router) is visible here for
// requireCompanyRole and every schema below.
export function createCompanyOfficeRoutes(controller: CompanyOfficeController): Router {
  const router = Router({ mergeParams: true });

  router.get(
    '/',
    requireAuth,
    requireCompanyRole('VIEWER'),
    validate({ params: companyIdParam }),
    controller.listOffices,
  );

  router.post(
    '/',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: companyIdParam, body: s.createOfficeBody }),
    controller.createOffice,
  );

  router.patch(
    '/:officeId',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: s.officeIdParam, body: s.updateOfficeBody }),
    controller.updateOffice,
  );

  router.delete(
    '/:officeId',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: s.officeIdParam }),
    controller.deleteOffice,
  );

  return router;
}
