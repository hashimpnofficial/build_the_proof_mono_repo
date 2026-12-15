import { Router } from 'express';
import { validate } from '@/middleware/validate.js';
import { requireAuth } from '@/middleware/authorize.js';
import { createRateLimiter } from '@/middleware/rate-limit.js';
import * as s from './skill.schema.js';
import type { SkillController } from './skill.controller.js';

// Reads are public, no auth — reference data feeds pickers on public forms too.
export function createSkillRoutes(controller: SkillController): Router {
  const router = Router();

  router.get('/skill-categories', controller.listCategories);
  router.get('/skills', validate({ query: s.listSkillsQuery }), controller.listSkills);

  // Signed-in users add a field the list lacks ("Other" in the proof editor). Tighter cap than
  // skills: fields are shown to everyone in the Category picker.
  router.post(
    '/skill-categories',
    requireAuth,
    createRateLimiter({
      windowMs: 60 * 60 * 1000,
      limit: 10,
      keyGenerator: (req) => req.auth?.userId ?? `ip:${req.ip ?? 'unknown'}`,
    }),
    validate({ body: s.createCategoryBody }),
    controller.createCategory,
  );

  // Signed-in users add a skill the list lacks. Capped per user so the shared taxonomy
  // cannot be flooded; every new row is still a normal, deactivatable skill.
  router.post(
    '/skills',
    requireAuth,
    createRateLimiter({
      windowMs: 60 * 60 * 1000,
      limit: 30,
      keyGenerator: (req) => req.auth?.userId ?? `ip:${req.ip ?? 'unknown'}`,
    }),
    validate({ body: s.createSkillBody }),
    controller.createSkill,
  );

  return router;
}
