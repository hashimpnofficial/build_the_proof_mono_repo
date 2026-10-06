import { Router } from 'express';
import { requireAuth, requireCompanyRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { companyIdParam, createOpportunityBody, listOpportunitiesQuery } from './opportunity.schema.js';
import type { OpportunityController } from './opportunity.controller.js';

// Mounted under /companies/:companyId/opportunities with mergeParams: true —
// :companyId (matched by the parent router) is visible here for
// requireCompanyRole and the schemas below. The bare-resource routes
// (/opportunities/:id, .../skills) live in opportunity.routes.ts instead,
// since they have no :companyId URL segment to gate on.
export function createOpportunityCompanyRoutes(controller: OpportunityController): Router {
  const router = Router({ mergeParams: true });

  router.post(
    '/',
    requireAuth,
    requireCompanyRole('RECRUITER'),
    validate({ params: companyIdParam, body: createOpportunityBody }),
    controller.createOpportunity,
  );

  router.get(
    '/',
    requireAuth,
    requireCompanyRole('VIEWER'),
    validate({ params: companyIdParam, query: listOpportunitiesQuery }),
    controller.listOpportunities,
  );

  return router;
}
