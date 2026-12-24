import { Router } from 'express';
import { requireAuth } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import * as s from './file.schema.js';
import type { FileController } from './file.controller.js';

export function createFileRoutes(controller: FileController): Router {
  const router = Router();

  // Anonymous callers may resolve a URL too — visibility is decided inside the
  // service (e.g. evidence on a VERIFIED proof is public), not by this gate.
  router.get('/:objectId/url', validate({ params: s.objectIdParam, query: s.fileUrlQuery }), controller.getUrl);

  router.delete('/:objectId', requireAuth, validate({ params: s.objectIdParam }), controller.remove);

  return router;
}
