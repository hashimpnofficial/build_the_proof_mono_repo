import { z } from 'zod';
import { MAX_PREVIEW_PAGES } from '@/lib/document-pages.js';
import { uuid } from '@/lib/validators.js';

export const objectIdParam = z
  .object({
    objectId: uuid,
  })
  .strict();

/** `page` asks for the picture of one page of a document instead of the file. */
export const fileUrlQuery = z.object({ page: z.coerce.number().int().min(1).max(MAX_PREVIEW_PAGES).optional() });
