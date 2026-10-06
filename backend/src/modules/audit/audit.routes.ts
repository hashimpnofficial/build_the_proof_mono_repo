import { Router } from 'express';
import { requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import * as s from './audit.schema.js';
import type { AuditController } from './audit.controller.js';

// Platform ADMIN only — a debugging endpoint, not the future Super Admin viewer.
export function createAuditRoutes(controller: AuditController): Router {
  const router = Router();

  router.get(
    '/audit-logs',
    requirePlatformRole('ADMIN'),
    validate({ query: s.listAuditLogsQuery }),
    controller.listEntries,
  );

  return router;
}
