import { z } from 'zod';
import { shortText, uuid } from '@/lib/validators.js';

export const listAuditLogsQuery = z
  .object({
    entityType: shortText(100).optional(),
    entityId: uuid.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (Boolean(data.entityType) !== Boolean(data.entityId)) {
      const path = data.entityType ? 'entityId' : 'entityType';
      ctx.addIssue({ code: 'custom', path: [path], message: 'entityType and entityId must be provided together' });
    }
  });
