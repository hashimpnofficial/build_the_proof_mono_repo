import { Router } from 'express';
import { optionalAuth } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { listPublicOpportunitiesQuery, publicOpportunityDetailParams } from './opportunity-public.schema.js';
import type { OpportunityPublicController } from './opportunity-public.controller.js';

// Mounted with no path prefix (like invite.routes.ts) — /public/... is not
// nested under any authenticated resource. optionalAuth documents "anonymous
// or authenticated, both fine" — the detail endpoint's `viewer` block differs
// by caller, everything else is identical either way.
export function createOpportunityPublicRoutes(controller: OpportunityPublicController): Router {
  const router = Router();

  router.get(
    '/public/opportunities',
    optionalAuth,
    validate({ query: listPublicOpportunitiesQuery }),
    controller.listPublicOpportunities,
  );

  router.get(
    '/public/companies/:companySlug/opportunities/:slug',
    optionalAuth,
    validate({ params: publicOpportunityDetailParams }),
    controller.getPublicOpportunity,
  );

  return router;
}
