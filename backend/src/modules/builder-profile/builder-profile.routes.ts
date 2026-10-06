import { Router } from 'express';
import { requireAuth } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import * as schema from './builder-profile.schema.js';
import type { BuilderProfileController } from './builder-profile.controller.js';

export function createBuilderProfileRoutes(controller: BuilderProfileController): Router {
  const router = Router();

  router.post(
    '/',
    requireAuth,
    validate({ body: schema.createProfileBody }),
    controller.createProfile
  );

  router.get(
    '/',
    requireAuth,
    controller.getProfile
  );

  router.patch(
    '/',
    requireAuth,
    validate({ body: schema.updateProfileBody }),
    controller.updateProfile
  );

  router.put(
    '/skills',
    requireAuth,
    validate({ body: schema.setSkillsBody }),
    controller.setSkills
  );

  router.post(
    '/experience',
    requireAuth,
    validate({ body: schema.createExperienceBody }),
    controller.addExperience
  );

  router.patch(
    '/experience/:id',
    requireAuth,
    validate({ body: schema.updateExperienceBody }),
    controller.updateExperience
  );

  router.delete(
    '/experience/:id',
    requireAuth,
    controller.deleteExperience
  );

  router.post(
    '/education',
    requireAuth,
    validate({ body: schema.createEducationBody }),
    controller.addEducation
  );

  router.patch(
    '/education/:id',
    requireAuth,
    validate({ body: schema.updateEducationBody }),
    controller.updateEducation
  );

  router.delete(
    '/education/:id',
    requireAuth,
    controller.deleteEducation
  );

  router.put(
    '/social-links',
    requireAuth,
    validate({ body: schema.setSocialLinksBody }),
    controller.setSocialLinks
  );

  router.post(
    '/onboarding',
    requireAuth,
    validate({ body: schema.onboardingBody }),
    controller.completeOnboarding
  );

  return router;
}
