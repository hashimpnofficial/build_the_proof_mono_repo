import { Router } from 'express';
import { requireAuth, requireCompanyRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { createCompanyOfficeRoutes } from './company-office.routes.js';
import { createCompanyMemberRoutes } from './company-member.routes.js';
import * as memberSchema from './company-member.schema.js';
import { createCompanyInviteRoutes, type CompanyInviteRateLimiters } from './company-invite.routes.js';
import * as s from './company.schema.js';
import type { CompanyController } from './company.controller.js';
import type { CompanyOfficeController } from './company-office.controller.js';
import type { CompanyMemberController } from './company-member.controller.js';
import type { CompanyInviteController } from './company-invite.controller.js';
import { createOpportunityCompanyRoutes } from '@/modules/opportunity/opportunity-company.routes.js';
import type { OpportunityController } from '@/modules/opportunity/opportunity.controller.js';
import { createCompanyVerificationRoutes } from './company-verification.routes.js';
import type { CompanyVerificationController } from './company-verification.controller.js';

export function createCompanyRoutes(
  controller: CompanyController,
  officeController: CompanyOfficeController,
  memberController: CompanyMemberController,
  inviteController: CompanyInviteController,
  opportunityController: OpportunityController,
  verificationController: CompanyVerificationController,
  inviteRateLimiters: CompanyInviteRateLimiters = {},
): Router {
  const router = Router();

  router.post('/', requireAuth, validate({ body: s.createCompanyBody }), controller.createCompany);

  router.get('/', requireAuth, validate({ query: s.listCompaniesQuery }), controller.listCompanies);

  router.get(
    '/:companyId',
    requireAuth,
    requireCompanyRole('VIEWER'),
    validate({ params: s.companyIdParam }),
    controller.getCompany,
  );

  router.patch(
    '/:companyId',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: s.companyIdParam, body: s.updateCompanyBody }),
    controller.updateCompany,
  );

  router.delete(
    '/:companyId',
    requireAuth,
    requireCompanyRole('OWNER'),
    validate({ params: s.companyIdParam }),
    controller.deleteCompany,
  );

  router.post(
    '/:companyId/logo/upload-url',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: s.companyIdParam, body: s.createLogoUploadBody }),
    controller.createLogoUploadUrl,
  );

  router.post(
    '/:companyId/logo/:objectId/complete',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: s.companyLogoObjectParam }),
    controller.completeLogoUpload,
  );

  router.patch(
    '/:companyId/career-page',
    requireAuth,
    requireCompanyRole('ADMIN'),
    validate({ params: s.companyIdParam, body: s.careerPageBody }),
    controller.updateCareerPage,
  );

  router.post(
    '/:companyId/transfer-ownership',
    requireAuth,
    requireCompanyRole('OWNER'),
    validate({ params: s.companyIdParam, body: memberSchema.transferOwnershipBody }),
    memberController.transferOwnership,
  );

  router.use('/:companyId/offices', createCompanyOfficeRoutes(officeController));
  router.use('/:companyId/members', createCompanyMemberRoutes(memberController));
  router.use('/:companyId/invites', createCompanyInviteRoutes(inviteController, inviteRateLimiters));
  router.use('/:companyId/opportunities', createOpportunityCompanyRoutes(opportunityController));
  router.use('/:companyId/verification', createCompanyVerificationRoutes(verificationController));

  return router;
}
