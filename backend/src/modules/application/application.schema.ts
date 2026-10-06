import { z } from 'zod';
import { ApplicationStage } from '@prisma/client';

export const applicationIdParam = z.object({
  id: z.string().uuid(),
});

export const opportunityIdParam = z.object({
  opportunityId: z.string().uuid(),
});

export const companyIdParam = z.object({
  companyId: z.string().uuid(),
});

export const createApplicationBody = z.object({
  shareConsent: z.boolean().optional(),
  coverNote: z.string().trim().max(2000).optional(),
  proofIds: z.array(z.string().uuid()).max(5).refine((ids) => new Set(ids).size === ids.length, {
    message: 'PROOF_ATTACHMENT_LIMIT_REACHED',
  }).optional(),
}).strict();

export const stageTransitionBody = z.object({
  toStage: z.nativeEnum(ApplicationStage).refine((val) => val !== 'REJECTED', {
    message: 'Use /reject for rejections',
  }),
  note: z.string().trim().min(5).optional(),
  expectedUpdatedAt: z.string().datetime(),
}).strict();

export const rejectApplicationBody = z.object({
  reason: z.string().trim().min(20).max(2000), // internal reason
  candidateMessage: z.string().trim().max(1000).optional(), // external
  expectedUpdatedAt: z.string().datetime(),
}).strict();

export const updateNotesBody = z.object({
  internalNote: z.string().trim().max(4000).optional(),
}).strict();

export const bulkStageBody = z.object({
  applicationIds: z.array(z.string().uuid()).min(1).max(100),
  toStage: z.nativeEnum(ApplicationStage).refine((val) => val !== 'REJECTED', {
    message: 'Bulk rejection not supported through this endpoint',
  }),
}).strict();

export const companyApplicationsQuery = z.object({
  opportunityId: z.string().uuid().optional(),
  stage: z.union([z.nativeEnum(ApplicationStage), z.array(z.nativeEnum(ApplicationStage))]).optional(),
  hasProofs: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  appliedAfter: z.string().datetime().optional(),
  appliedBefore: z.string().datetime().optional(),
  q: z.string().trim().min(2).max(100).optional(),
  skillId: z.union([z.string().uuid(), z.array(z.string().uuid())]).optional(),
  includeWithdrawn: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

export const builderApplicationsQuery = z.object({
  stage: z.union([z.nativeEnum(ApplicationStage), z.array(z.nativeEnum(ApplicationStage))]).optional(),
  outcome: z.enum(['HIRED', 'REJECTED']).optional(),
  companySlug: z.string().optional(),
  includeWithdrawn: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

export const stageCountsQuery = z.object({
  opportunityId: z.string().uuid().optional(),
});

export const attachProofBody = z.object({
  proofId: z.string().uuid(),
}).strict();

export const attachProofsBody = z.object({
  shareConsent: z.literal(true),
  proofIds: z.array(z.string().uuid()).max(5).refine((items) => new Set(items).size === items.length, {
    message: 'Duplicate proof IDs are not allowed',
  }),
});

export const attachmentIdParam = z.object({
  id: z.string().uuid(),
  attachmentId: z.string().uuid(),
});
