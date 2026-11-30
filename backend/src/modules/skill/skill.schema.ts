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

// A builder or company user adds a skill the taxonomy does not have yet (LinkedIn-style "Add skill").
export const createSkillBody = z
  .object({
    name: z
      .string()
      .transform((value) => value.trim().replace(/\s+/g, ' '))
      .pipe(z.string().min(1, 'Enter a skill name').max(60, 'Keep skill names to 60 characters')),
    categoryId: uuid,
  })
  .strict();
