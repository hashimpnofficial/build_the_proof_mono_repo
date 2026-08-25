import { z } from 'zod';
import { uuid } from '@/lib/validators.js';

// Same two-step upload contract as the company logo (company.schema.ts's
// createLogoUploadBody) — one verification document per upload.
export const createDocumentUploadBody = z
  .object({
    filename: z.string().trim().min(1).max(255),
    mimeType: z.string().min(1),
    sizeBytes: z.number().int().min(1),
    label: z.string().trim().max(120).optional(),
  })
  .strict();

export const documentObjectParam = z.object({ companyId: uuid, objectId: uuid });

export const completeDocumentUploadBody = z.object({ label: z.string().trim().max(120).optional() }).strict();

export const rejectBody = z.object({
  reason: z.string().min(20, 'Reason must be at least 20 characters long'),
}).strict();

export const suspendBody = z.object({
  reason: z.string().min(20, 'Reason must be at least 20 characters long'),
}).strict();

export type RejectBody = z.infer<typeof rejectBody>;
export type SuspendBody = z.infer<typeof suspendBody>;
