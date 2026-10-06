import { z } from 'zod';
import { countryCode, uuid } from '@/lib/validators.js';

export const officeIdParam = z.object({ companyId: uuid, officeId: uuid });

// VR-67 through VR-73.
export const createOfficeBody = z
  .object({
    label: z.string().trim().min(1).max(120),
    addressLine1: z.string().trim().min(1).max(200),
    addressLine2: z.string().trim().max(200).optional(),
    city: z.string().trim().min(1).max(120),
    region: z.string().trim().max(120).optional(),
    postalCode: z.string().trim().max(20).optional(),
    country: countryCode,
    isPrimary: z.boolean().optional(),
  })
  .strict();

export const updateOfficeBody = createOfficeBody.partial().strict();
