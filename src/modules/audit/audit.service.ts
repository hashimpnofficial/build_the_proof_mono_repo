import type { Prisma, PrismaClient } from '@prisma/client';
import { decodeCursor, encodeCursor } from '@/lib/cursor.js';
import * as repo from './audit.repository.js';
import type { AuditEntryInput } from './audit.repository.js';
import { toAuditLogDto, type AuditLogDto } from './audit.mapper.js';

type Tx = Prisma.TransactionClient | PrismaClient;

// Every call site is expected to pass the enclosing transaction's tx (module
// README) — an entry can never exist for a rolled-back change, and a change
// can never exist without its entry. tx is optional only so a call outside a
// transaction (e.g. a debug script) still writes via the shared prisma client.
export async function record(entry: AuditEntryInput, tx?: Tx): Promise<void> {
  await repo.createEntry(entry, tx);
}

export interface ListEntriesParams {
  entityType?: string;
  entityId?: string;
  cursor?: string;
  limit: number;
}

export interface AuditLogsPage {
  entries: AuditLogDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

// The wire cursor's createdAt is a string — JSON round-tripping turns a Date
// into an ISO string, so it's decoded back into a Date before reaching the repository.
interface WireCursor {
  createdAt: string;
  id: string;
}

export async function listEntries(params: ListEntriesParams): Promise<AuditLogsPage> {
  const decoded = params.cursor ? decodeCursor<WireCursor>(params.cursor) : undefined;

  const rows = await repo.findEntries({
    ...(params.entityType ? { entityType: params.entityType } : {}),
    ...(params.entityId ? { entityId: params.entityId } : {}),
    ...(decoded ? { cursor: { createdAt: new Date(decoded.createdAt), id: decoded.id } } : {}),
    limit: params.limit + 1,
  });

  const hasMore = rows.length > params.limit;
  const page = hasMore ? rows.slice(0, params.limit) : rows;
  const last = page[page.length - 1];

  return {
    entries: page.map(toAuditLogDto),
    hasMore,
    nextCursor:
      hasMore && last ? encodeCursor<WireCursor>({ createdAt: last.createdAt.toISOString(), id: last.id }) : null,
  };
}
