import { Router } from 'express';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import * as schema from './builder-profile.schema.js';
import type { BuilderResumeController } from './builder-resume.controller.js';

export function createBuilderResumeRoutes(controller: BuilderResumeController): Router {
  const router = Router();

  // All resume endpoints sit under /builder-profile/resume
  router.post(
    '/upload-url',
    requireAuth,
    requirePlatformRole('BUILDER'),
    validate({ body: schema.uploadResumeBody }),
    controller.createUploadUrl
  );

  router.post(
    '/:objectId/complete',
    requireAuth,
    requirePlatformRole('BUILDER'),
    controller.completeUpload
  );

  router.get(
    '/',
    requireAuth,
    controller.getResumeUrl
  );

  router.delete(
    '/',
    requireAuth,
    requirePlatformRole('BUILDER'),
    controller.deleteResume
  );

  return router;
}
