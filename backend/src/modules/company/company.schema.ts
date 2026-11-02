import { z } from 'zod';
import { CompanySizeBand, Industry } from '@prisma/client';
import { hexColor, httpsUrl, markdownText, uuid } from '@/lib/validators.js';

export const companyIdParam = z.object({ companyId: uuid });

export const companyLogoObjectParam = z.object({ companyId: uuid, objectId: uuid });

// slug and verificationStatus are server-derived — never accepted from a client
// (same rule as a proof's slug/status, validation-rules.md's "Company" section).
export const createCompanyBody = z
  .object({
    legalName: z.string().trim().min(2).max(200),
    displayName: z.string().trim().min(2).max(120),
    description: z.string().trim().max(500).optional(), // PRD v2 §8.11: 500 characters
    industry: z.nativeEnum(Industry).optional(),
    sizeBand: z.nativeEnum(CompanySizeBand).optional(),
    website: httpsUrl.optional(),
    foundedYear: z.number().int().min(1800).max(new Date().getFullYear()).optional(),
  })
  .strict();

// brandColor (VR-62) lives on the general update endpoint, not the career-page one —
// api/company.md §1: "Any subset of the create fields, plus brandColor".
export const updateCompanyBody = createCompanyBody.partial().extend({ brandColor: hexColor.optional() }).strict();

export const listCompaniesQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().optional(),
  })
  .strict();

// files.md's generic two-step upload contract — the presign request body.
export const createLogoUploadBody = z
  .object({
    filename: z.string().trim().min(1).max(255),
    mimeType: z.string().min(1),
    sizeBytes: z.number().int().min(1),
  })
  .strict();

// VR-63 (careerHeadline ≤160), VR-64 (careerAbout ≤4000). isCareerPageLive is
// accepted at any verificationStatus — eligibility is a separate, reused predicate
// (company.policy.ts's isCareerPageEligible), not a precondition on this write.
export const careerPageBody = z
  .object({
    careerHeadline: z.string().trim().max(160).optional(),
    careerAbout: markdownText(4000).optional(),
    isCareerPageLive: z.boolean().optional(),
  })
  .strict();
