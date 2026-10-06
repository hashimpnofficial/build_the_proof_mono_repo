import type { AuditLog } from '@prisma/client';

export interface AuditLogDto {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  metadata: unknown;
  createdAt: Date;
}

export function toAuditLogDto(entry: AuditLog): AuditLogDto {
  return {
    id: entry.id,
    actorId: entry.actorId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    before: entry.before,
    after: entry.after,
    metadata: entry.metadata,
    createdAt: entry.createdAt,
  };
}
