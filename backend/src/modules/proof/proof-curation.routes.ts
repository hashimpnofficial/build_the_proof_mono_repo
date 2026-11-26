import { Router } from 'express';
import { requireAuth } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { z } from 'zod';
import type { createProofCurationController } from './proof-curation.controller.js';

const proofIdParam = z.object({ id: z.string().guid() });

export function createProofCurationRoutes(controller: ReturnType<typeof createProofCurationController>) {
  const routes = Router();

  routes.post('/:id/feature',
    requireAuth,
    validate({ params: proofIdParam }),
    controller.featureProof
  );

  routes.post('/:id/unfeature',
    requireAuth,
    validate({ params: proofIdParam }),
    controller.unfeatureProof
  );

  routes.post('/:id/archive',
    requireAuth,
    validate({ params: proofIdParam }),
    controller.archiveProof
  );

  routes.post('/:id/restore',
    requireAuth,
    validate({ params: proofIdParam }),
    controller.restoreProof
  );

  routes.get('/:id/history',
    requireAuth,
    validate({ params: proofIdParam }),
    controller.getHistory
  );

  return routes;
}
