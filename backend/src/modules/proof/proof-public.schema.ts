import { z } from 'zod';
import { AvailabilityStatus } from '@prisma/client';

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
  role: z.string().trim().max(100).optional(),
  location: z.string().trim().max(100).optional(),
  availability: z.nativeEnum(AvailabilityStatus).or(z.literal('')).optional().transform(value => value || undefined),
  publishedAfter: z.coerce.date().optional(),
  publishedBefore: z.coerce.date().optional(),
  sort: z.enum(['publishedAt', 'views']).default('publishedAt'),
  limit: z.coerce.number().min(1).max(50).default(20),
  cursor: z.string().optional(),
}).strict();

export type ListPublicProofsQuery = z.infer<typeof listPublicProofsQuery>;
