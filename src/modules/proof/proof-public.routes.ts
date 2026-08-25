import { Router } from 'express';
import { requireAuth } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import * as schema from './proof-public.schema.js';
import type { ProofPublicController } from './proof-public.controller.js';

export function createProofPublicRoutes(controller: ProofPublicController): Router {
  const router = Router();

  // Public proof retrieval
  router.get(
    '/',
    validate({ query: schema.listPublicProofsQuery }),
    controller.listPublicProofs
  );

  router.get(
    '/:slug',
    controller.getPublicProofBySlug
  );

  router.post(
    '/:slug/view',
    // Rate limiters should ideally be added here for 60/min/IP
    controller.recordView
  );

  return router;
}
