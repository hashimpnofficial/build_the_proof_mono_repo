import { z } from 'zod';
import { uuid } from '@/lib/validators.js';

export const listSkillsQuery = z
  .object({
    categoryId: uuid.optional(),
    q: z.string().trim().min(2).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().optional(),
  })
  .strict();
