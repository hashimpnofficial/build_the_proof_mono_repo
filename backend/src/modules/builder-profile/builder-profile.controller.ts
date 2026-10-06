import type { Request, Response } from 'express';
import { ok } from '@/lib/response.js';
import * as service from './builder-profile.service.js';
import { toProfileDto, type ProfileWithRelations } from './builder-profile.mapper.js';
import type {
  CreateProfileBody,
  UpdateProfileBody,
  SetSkillsBody,
  CreateExperienceBody,
  UpdateExperienceBody,
  CreateEducationBody,
  UpdateEducationBody,
  SetSocialLinksBody,
  OnboardingBody,
} from './builder-profile.schema.js';
import type { ResumeUploadCompleter } from './builder-profile.service.js';

export function createBuilderProfileController(deps: { fileService?: ResumeUploadCompleter } = {}) {
  return {
    async createProfile(req: Request, res: Response) {
      const data = req.body as CreateProfileBody;
      const result = await service.createProfile(req.auth!, data);
      res.status(201).json(ok(toProfileDto(result as ProfileWithRelations)));
    },

    async getProfile(req: Request, res: Response) {
      const result = await service.getProfile(req.auth!);
      res.status(200).json(ok(toProfileDto(result as ProfileWithRelations)));
    },

    async updateProfile(req: Request, res: Response) {
      const data = req.body as UpdateProfileBody;
      const result = await service.updateProfile(req.auth!, data);
      res.status(200).json(ok(toProfileDto(result as ProfileWithRelations)));
    },

    async setSkills(req: Request, res: Response) {
      const data = req.body as SetSkillsBody;
      const result = await service.setSkills(req.auth!, data);
      res.status(200).json(ok(toProfileDto(result as ProfileWithRelations)));
    },

    async addExperience(req: Request, res: Response) {
      const data = req.body as CreateExperienceBody;
      const result = await service.addExperience(req.auth!, data);
      res.status(201).json(ok(toProfileDto(result as ProfileWithRelations)));
    },

    async updateExperience(req: Request, res: Response) {
      const { id } = req.params as { id: string };
      const data = req.body as UpdateExperienceBody;
      const result = await service.updateExperience(req.auth!, id, data);
      res.status(200).json(ok(toProfileDto(result as ProfileWithRelations)));
    },

    async deleteExperience(req: Request, res: Response) {
      const { id } = req.params as { id: string };
      await service.deleteExperience(req.auth!, id);
      res.status(204).end();
    },

    async addEducation(req: Request, res: Response) {
      const data = req.body as CreateEducationBody;
      const result = await service.addEducation(req.auth!, data);
      res.status(201).json(ok(toProfileDto(result as ProfileWithRelations)));
    },

    async updateEducation(req: Request, res: Response) {
      const { id } = req.params as { id: string };
      const data = req.body as UpdateEducationBody;
      const result = await service.updateEducation(req.auth!, id, data);
      res.status(200).json(ok(toProfileDto(result as ProfileWithRelations)));
    },

    async deleteEducation(req: Request, res: Response) {
      const { id } = req.params as { id: string };
      await service.deleteEducation(req.auth!, id);
      res.status(204).end();
    },

    async setSocialLinks(req: Request, res: Response) {
      const data = req.body as SetSocialLinksBody;
      const result = await service.setSocialLinks(req.auth!, data);
      res.status(200).json(ok(toProfileDto(result as ProfileWithRelations)));
    },

    async completeOnboarding(req: Request, res: Response) {
      const data = req.body as OnboardingBody;
      const result = await service.completeOnboarding(req.auth!, data, deps.fileService);
      res.status(201).json(ok(toProfileDto(result as ProfileWithRelations)));
    },
  };
}

export type BuilderProfileController = ReturnType<typeof createBuilderProfileController>;
