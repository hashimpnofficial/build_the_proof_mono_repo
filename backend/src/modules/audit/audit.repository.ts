import { Prisma, type AuditLog, type PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export interface AuditCursor {
  createdAt: Date;
  id: string;
}

export interface AuditEntryInput {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface FindEntriesParams {
  entityType?: string;
  entityId?: string;
  cursor?: AuditCursor;
  limit: number;
}

export function createEntry(entry: AuditEntryInput, tx: Tx = prisma): Promise<AuditLog> {
  return tx.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      before: (entry.before as Prisma.InputJsonValue | undefined) ?? Prisma.DbNull,
      after: (entry.after as Prisma.InputJsonValue | undefined) ?? Prisma.DbNull,
      metadata: (entry.metadata as Prisma.InputJsonValue | undefined) ?? Prisma.DbNull,
    },
  });
}

export function findEntries(params: FindEntriesParams, tx: Tx = prisma): Promise<AuditLog[]> {
  const { entityType, entityId, cursor, limit } = params;

  return tx.auditLog.findMany({
    where: {
      ...(entityType ? { entityType } : {}),
      ...(entityId ? { entityId } : {}),
      // Keyset pagination on (createdAt, id) descending — a total order, so
      // newest-first paging stays stable even as rows are inserted between requests.
      ...(cursor
        ? {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              { createdAt: cursor.createdAt, id: { lt: cursor.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit,
  });
}
