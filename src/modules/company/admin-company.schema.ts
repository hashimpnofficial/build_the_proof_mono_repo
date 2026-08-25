import { z } from 'zod';
import { Industry, VerificationStatus } from '@prisma/client';

// verificationStatus is repeatable — Express parses a single occurrence as a
// bare string and multiple occurrences as an array, so both shapes are accepted
// and normalized to an array (VR-129: enum filters, exact match, uppercase).
const verificationStatusFilter = z
  .union([z.nativeEnum(VerificationStatus), z.array(z.nativeEnum(VerificationStatus))])
  .transform((v) => (Array.isArray(v) ? v : [v]));

// Query strings are always strings — 'true'/'false', never a real boolean.
const booleanFilter = z.enum(['true', 'false']).transform((v) => v === 'true');

export const listAdminCompaniesQuery = z
  .object({
    verificationStatus: verificationStatusFilter.optional(),
    isSuspended: booleanFilter.optional(),
    industry: z.nativeEnum(Industry).optional(),
    q: z.string().trim().min(2).max(100).optional(), // VR-128
    sort: z.enum(['createdAt', 'displayName', 'verifiedAt']).default('createdAt'), // VR-126
    order: z.enum(['asc', 'desc']).default('desc'), // VR-127
    limit: z.coerce.number().int().min(1).max(100).default(20), // VR-124
    cursor: z.string().optional(), // VR-125, decoded by lib/cursor.ts
  })
  .strict(); // VR-131
