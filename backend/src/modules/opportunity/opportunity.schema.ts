import { z } from 'zod';
import { CompensationPeriod, ExperienceLevel, OpportunityStatus, OpportunityType, WorkMode } from '@prisma/client';
import { currencyCode, isoDate, longText, markdownText, patchOf, positiveInt, uuid } from '@/lib/validators.js';

export const companyIdParam = z.object({ companyId: uuid });

// The API path segment is literally :id (api/opportunities.md), not :opportunityId.
export const opportunityIdParam = z.object({ id: uuid });

const skillAssignment = z
  .object({
    skillId: uuid,
    isRequired: z.boolean().default(true),
  })
  .strict();

const skillsField = z
  .array(skillAssignment)
  .max(20) // VR-95
  .refine((skills) => new Set(skills.map((s) => s.skillId)).size === skills.length, {
    message: 'duplicate skillId',
  });

// slug/status/timestamps are server-derived — never accepted from a client.
export const createOpportunityBody = z
  .object({
    title: z.string().trim().min(5).max(160), // VR-89
    description: markdownText(2_000).optional(), // PRD v2 §8.3: 2,000 characters (≥100 enforced only at publish)
    responsibilities: longText(10_000).optional(), // VR-94
    requirements: longText(10_000).optional(), // VR-94
    type: z.nativeEnum(OpportunityType), // VR-90
    workMode: z.nativeEnum(WorkMode), // VR-91
    experienceLevel: z.nativeEnum(ExperienceLevel), // VR-92
    officeId: uuid.optional(), // VR-96
    locationText: z.string().trim().max(160).optional(), // VR-97
    skills: skillsField.optional(),
    compensationMin: positiveInt.optional(), // VR-98
    compensationMax: positiveInt.optional(),
    compensationCurrency: currencyCode.optional(), // VR-99
    compensationPeriod: z.nativeEnum(CompensationPeriod).optional(), // VR-100
    headcount: z.number().int().min(1).max(999).default(1), // VR-101
    applicationDeadline: isoDate.optional(), // VR-102 (future-at-publish is ticket 111's)
    hiringManagerId: uuid.optional(), // VR-103
    skillCategoryId: uuid.optional(),
    educationRequirement: z.string().trim().min(1).max(160).optional(),
  })
  .strict();

// Whole-set skills replacement lives on its own endpoint (PUT .../skills), not
// folded into this partial update — see opportunity.service.ts's updateOpportunity.
export const updateOpportunityBody = patchOf(createOpportunityBody.omit({ skills: true })).extend({officeId:uuid.nullable().optional(),locationText:z.string().trim().max(160).nullable().optional(),compensationMin:positiveInt.nullable().optional(),compensationMax:positiveInt.nullable().optional(),compensationCurrency:currencyCode.nullable().optional(),compensationPeriod:z.nativeEnum(CompensationPeriod).nullable().optional(),applicationDeadline:isoDate.nullable().optional(),skillCategoryId:uuid.nullable().optional(),educationRequirement:z.string().trim().max(160).nullable().optional()}).strict();

export const putSkillsBody = z.object({ skills: skillsField }).strict();

// Repeatable filters: Express parses one occurrence as a bare value and several
// as an array — normalize both shapes to an array (matches admin-company.schema.ts).
const repeatable = <T extends z.ZodTypeAny>(schema: T) =>
  z.union([schema, z.array(schema)]).transform((v) => (Array.isArray(v) ? v : [v]));

export const listOpportunitiesQuery = z
  .object({
    status: repeatable(z.nativeEnum(OpportunityStatus)).optional(),
    type: repeatable(z.nativeEnum(OpportunityType)).optional(),
    workMode: z.nativeEnum(WorkMode).optional(),
    experienceLevel: repeatable(z.nativeEnum(ExperienceLevel)).optional(),
    officeId: uuid.optional(),
    hiringManagerId: uuid.optional(),
    skillId: repeatable(uuid).optional(),
    q: z.string().trim().min(2).max(100).optional(),
    sort: z.enum(['createdAt', 'publishedAt', 'title', 'applicationCount']).default('createdAt'),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().optional(),
  })
  .strict();
