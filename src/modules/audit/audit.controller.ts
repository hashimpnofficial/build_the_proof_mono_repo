import type { Request, Response } from 'express';
import { okList } from '@/lib/response.js';
import * as service from './audit.service.js';
import type { listAuditLogsQuery } from './audit.schema.js';
import type { z } from 'zod';

export function createAuditController() {
  return {
    async listEntries(req: Request, res: Response): Promise<void> {
      const query = req.query as unknown as z.infer<typeof listAuditLogsQuery>;
      const page = await service.listEntries({
        limit: query.limit,
        ...(query.entityType ? { entityType: query.entityType } : {}),
        ...(query.entityId ? { entityId: query.entityId } : {}),
        ...(query.cursor ? { cursor: query.cursor } : {}),
      });
      res.status(200).json(okList(page.entries, { nextCursor: page.nextCursor, hasMore: page.hasMore }));
    },
  };
}

export type AuditController = ReturnType<typeof createAuditController>;
