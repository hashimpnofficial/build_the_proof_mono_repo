import { Router } from 'express';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import * as schema from '@/modules/proof/proof-public.schema.js';
import type { BuilderPortfolioController } from './builder-portfolio.controller.js';

export function createBuilderPortfolioRoutes(controller: BuilderPortfolioController): Router {
  const router = Router();

  // Public portfolio routes
  router.get(
    '/public/builders/:username',
    controller.getPublicProfile
  );

  router.get(
    '/public/builders/:username/proofs',
    validate({ query: schema.listPublicProofsQuery }),
    controller.getPublicProfileProofs
  );

  // Authenticated route for profile strength
  router.get(
    '/builder-profile/strength',
    requireAuth,
    requirePlatformRole('BUILDER'),
    controller.getProfileStrength
  );

  return router;
}
