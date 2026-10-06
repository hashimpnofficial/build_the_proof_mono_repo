import { z } from 'zod';
import { ProofStatus } from '@prisma/client';

export const proofIdParam = z.object({
  id: z.string().uuid(),
});

export const createProofBody = z.object({
  title: z.string().trim().min(5).max(100),
  summary: z.string().trim().min(10).max(300),
  description: z.string().trim().min(50).max(5000),
  skillCategoryId: z.string().uuid(),
  skillIds: z.array(z.string().uuid()).min(1).max(10).refine((ids) => new Set(ids).size === ids.length, {
    message: 'Duplicate skills are not allowed',
  }),
  templateId: z.string().uuid().optional(),
  roleTitle: z.string().trim().max(100).optional(),
  challenge: z.string().trim().max(2000).optional(),
  contribution: z.string().trim().max(2000).optional(),
  outcome: z.string().trim().max(2000).optional(),
  timelineStart: z.string().datetime().optional(),
  timelineEnd: z.string().datetime().optional(),
  tools: z.array(z.string().trim()).max(20).optional(),
  contentBlocks: z.array(z.any()).optional(),
}).strict();

export const updateProofBody = createProofBody.partial().strict();

export const proofQuery = z.object({
  status: z.union([z.nativeEnum(ProofStatus), z.array(z.nativeEnum(ProofStatus))]).optional(),
  skillCategoryId: z.string().uuid().optional(),
  skillId: z.union([z.string().uuid(), z.array(z.string().uuid())]).optional(),
  q: z.string().trim().min(2).max(100).optional(),
  sort: z.enum(['createdAt', 'updatedAt']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});
