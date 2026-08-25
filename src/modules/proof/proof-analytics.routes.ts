import { Router } from 'express';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import * as s from './proof.schema.js';
import type { ProofAnalyticsController } from './proof-analytics.controller.js';

export function createProofAnalyticsRoutes(controller: ProofAnalyticsController): Router {
  const router = Router();

  router.get(
    '/analytics/summary',
    requireAuth,
    requirePlatformRole('BUILDER'),
    controller.getAnalyticsSummary
  );

  router.get(
    '/:id/analytics',
    requireAuth,
    validate({ params: s.proofIdParam }),
    controller.getProofAnalytics
  );

  return router;
}
