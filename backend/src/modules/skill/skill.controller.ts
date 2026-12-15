import type { Request, Response } from 'express';
import { ok, okList } from '@/lib/response.js';
import * as service from './skill.service.js';
import type { createCategoryBody, createSkillBody, listSkillsQuery } from './skill.schema.js';
import type { z } from 'zod';

export function createSkillController() {
  return {
    async listCategories(_req: Request, res: Response): Promise<void> {
      const categories = await service.listCategories();
      res.status(200).json(okList(categories, { nextCursor: null, hasMore: false }));
    },

    async createCategory(req: Request, res: Response): Promise<void> {
      const body = req.body as z.infer<typeof createCategoryBody>;
      const result = await service.createCategory(body);
      res.status(result.created ? 201 : 200).json(ok(result.category));
    },

    async listSkills(req: Request, res: Response): Promise<void> {
      const query = req.query as unknown as z.infer<typeof listSkillsQuery>;
      const page = await service.listSkills({
        limit: query.limit,
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.q ? { q: query.q } : {}),
        ...(query.cursor ? { cursor: query.cursor } : {}),
      });
      res.status(200).json(okList(page.skills, { nextCursor: page.nextCursor, hasMore: page.hasMore }));
    },

    async createSkill(req: Request, res: Response): Promise<void> {
      const body = req.body as z.infer<typeof createSkillBody>;
      const result = await service.createSkill(body);
      res.status(result.created ? 201 : 200).json(ok(result.skill));
    },
  };
}

export type SkillController = ReturnType<typeof createSkillController>;
