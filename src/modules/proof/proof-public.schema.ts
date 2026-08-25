import { z } from 'zod';

export const listPublicProofsQuery = z.object({
  q: z.string().max(100).optional(),
  skillCategorySlug: z.string().max(50).optional(),
  skillSlug: z.union([
    z.string().max(50),
    z.array(z.string().max(50))
  ]).optional().transform(val => {
    if (!val) return undefined;
    return Array.isArray(val) ? val : [val];
  }),
  verifiedAfter: z.coerce.date().optional(),
  verifiedBefore: z.coerce.date().optional(),
  sort: z.enum(['verifiedAt', 'views']).default('verifiedAt'),
  limit: z.coerce.number().min(1).max(50).default(20),
  cursor: z.string().optional(),
}).strict();

export type ListPublicProofsQuery = z.infer<typeof listPublicProofsQuery>;
