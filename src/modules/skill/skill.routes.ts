import { Router } from 'express';
import { validate } from '@/middleware/validate.js';
import * as s from './skill.schema.js';
import type { SkillController } from './skill.controller.js';

// Both public, no auth — reference data feeds pickers on public forms too.
export function createSkillRoutes(controller: SkillController): Router {
  const router = Router();

  router.get('/skill-categories', controller.listCategories);
  router.get('/skills', validate({ query: s.listSkillsQuery }), controller.listSkills);

  return router;
}
