import { Router } from 'express';
import { requireAuth } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { opportunityIdParam, putSkillsBody, updateOpportunityBody } from './opportunity.schema.js';
import type { OpportunityController } from './opportunity.controller.js';

// Mounted with no path prefix (like invite.routes.ts) — these are bare
// resource-id routes with no :companyId URL segment, so authorization is
// service-layer (assertCanManageOpportunity/hasCompanyRole via
// opportunity.service.ts), not requireCompanyRole middleware.
export function createOpportunityRoutes(controller: OpportunityController): Router {
  const router = Router();

  router.get('/opportunities/:id', requireAuth, validate({ params: opportunityIdParam }), controller.getOpportunity);

  router.patch(
    '/opportunities/:id',
    requireAuth,
    validate({ params: opportunityIdParam, body: updateOpportunityBody }),
    controller.updateOpportunity,
  );

  router.delete(
    '/opportunities/:id',
    requireAuth,
    validate({ params: opportunityIdParam }),
    controller.deleteOpportunity,
  );

  router.put(
    '/opportunities/:id/skills',
    requireAuth,
    validate({ params: opportunityIdParam, body: putSkillsBody }),
    controller.replaceSkills,
  );

  // AC-6/BR-73: no reopen endpoint exists — CLOSED -> PUBLISHED is not a route
  // here or anywhere else; duplicate is the only supported repost path.
  router.post(
    '/opportunities/:id/publish',
    requireAuth,
    validate({ params: opportunityIdParam }),
    controller.publishOpportunity,
  );

  router.post(
    '/opportunities/:id/close',
    requireAuth,
    validate({ params: opportunityIdParam }),
    controller.closeOpportunity,
  );

  router.post(
    '/opportunities/:id/archive',
    requireAuth,
    validate({ params: opportunityIdParam }),
    controller.archiveOpportunity,
  );

  router.post(
    '/opportunities/:id/restore',
    requireAuth,
    validate({ params: opportunityIdParam }),
    controller.restoreOpportunity,
  );

  router.post(
    '/opportunities/:id/duplicate',
    requireAuth,
    validate({ params: opportunityIdParam }),
    controller.duplicateOpportunity,
  );

  return router;
}
