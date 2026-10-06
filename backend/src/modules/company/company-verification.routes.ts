import { Router } from 'express';
import { requireAuth, requireCompanyRole, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { companyIdParam } from './company.schema.js';
import * as schema from './company-verification.schema.js';
import type { CompanyVerificationController } from './company-verification.controller.js';

export function createCompanyVerificationRoutes(controller: CompanyVerificationController): Router {
  const router = Router({ mergeParams: true });

  router.post(
    '/submit',
    requireAuth,
    requireCompanyRole('ADMIN'),
    controller.submitVerification
  );

  router.get(
    '/',
    requireAuth,
    requireCompanyRole('VIEWER'),
    controller.getVerificationStatus
  );

  router.post(
    '/documents/upload-url',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: companyIdParam, body: schema.createDocumentUploadBody }),
    controller.createDocumentUploadUrl
  );

  router.post(
    '/documents/:objectId/complete',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: schema.documentObjectParam, body: schema.completeDocumentUploadBody }),
    controller.completeDocumentUpload
  );

  return router;
}

export function createAdminCompanyVerificationRoutes(controller: CompanyVerificationController): Router {
  const router = Router({ mergeParams: true });

  router.post(
    '/approve',
    requireAuth,
    requirePlatformRole('ADMIN'),
    controller.approveCompany
  );

  router.post(
    '/reject',
    requireAuth,
    requirePlatformRole('ADMIN'),
    validate({ body: schema.rejectBody }),
    controller.rejectCompany
  );

  router.post(
    '/suspend',
    requireAuth,
    requirePlatformRole('ADMIN'),
    validate({ body: schema.suspendBody }),
    controller.suspendCompany
  );

  router.post(
    '/reinstate',
    requireAuth,
    requirePlatformRole('ADMIN'),
    controller.reinstateCompany
  );

  return router;
}
