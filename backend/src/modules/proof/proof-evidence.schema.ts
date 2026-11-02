import { z } from 'zod';

export const uploadUrlBody = z.object({
  filename: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(127),
  sizeBytes: z.number().int().positive(),
}).strict();

export const completeUploadBody = z.object({
  label: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  presentation: z.enum(["LINK","IMAGE","VIDEO","DOCUMENT"]).optional(),
}).strict();

export const addLinkBody = z.object({
  url: z.string().url().refine((url) => url.startsWith('https://'), {
    message: 'Link must use HTTPS',
  }),
  label: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  presentation: z.enum(["LINK","IMAGE","VIDEO","DOCUMENT"]).optional(),
}).strict();

export const reorderBody = z.object({
  fileIds: z.array(z.string().uuid()).min(1).max(20).refine(ids => new Set(ids).size === ids.length, 'Duplicate evidence IDs are not allowed'),
}).strict();

export const fileIdParam = z.object({
  fileId: z.string().uuid(),
});

export const objectIdParam = z.object({
  objectId: z.string().uuid(),
});
