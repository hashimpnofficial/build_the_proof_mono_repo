import { Router } from 'express';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { proofIdParam } from './proof.schema.js';
import { takedownBody } from './proof-review.schema.js';
import type { createProofReviewController } from './proof-review.controller.js';

export function createProofReviewRoutes(ctrl: ReturnType<typeof createProofReviewController>) {
  const routes = Router();

  routes.post(
    '/:id/takedown',
    requireAuth,
    requirePlatformRole('ADMIN'),
    validate({ params: proofIdParam, body: takedownBody }),
    ctrl.takedownProof,
  );

  routes.post(
    '/:id/reinstate',
    requireAuth,
    requirePlatformRole('ADMIN'),
    validate({ params: proofIdParam }),
    ctrl.reinstateProof,
  );

  return routes;
}
