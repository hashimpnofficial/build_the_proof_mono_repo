import { z } from 'zod';
import { ExperienceLevel, OpportunityType, WorkMode } from '@prisma/client';
import { countryCode, slug } from '@/lib/validators.js';

export const publicOpportunityDetailParams = z.object({ companySlug: slug, slug });

const repeatable = <T extends z.ZodTypeAny>(schema: T) =>
  z.union([schema, z.array(schema)]).transform((v) => (Array.isArray(v) ? v : [v]));

export const listPublicOpportunitiesQuery = z
  .object({
    type: repeatable(z.nativeEnum(OpportunityType)).optional(),
    workMode: repeatable(z.nativeEnum(WorkMode)).optional(),
    experienceLevel: repeatable(z.nativeEnum(ExperienceLevel)).optional(),
    skillSlug: repeatable(slug).optional(),
    companySlug: slug.optional(),
    country: countryCode.optional(),
    city: z.string().trim().min(1).max(120).optional(),
    q: z.string().trim().min(2).max(100).optional(),
    sort: z.enum(['publishedAt', 'applicationDeadline']).default('publishedAt'),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().optional(),
  })
  .strict();
