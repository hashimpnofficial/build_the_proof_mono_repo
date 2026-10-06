import { describe, expect, it } from 'vitest';
import type { AuditLog } from '@prisma/client';
import { toAuditLogDto } from '@/modules/audit/audit.mapper.js';

function anAuditLog(overrides: Partial<AuditLog> = {}): AuditLog {
  return {
    id: 'log-1',
    actorId: 'user-1',
    action: 'company.verification.approved',
    entityType: 'Company',
    entityId: 'company-1',
    before: { status: 'PENDING' },
    after: { status: 'PUBLISHED' },
    metadata: null,
    createdAt: new Date('2026-08-06T10:30:00.000Z'),
    ...overrides,
  };
}

describe('toAuditLogDto', () => {
  it('exposes exactly the agreed key set', () => {
    const dto = toAuditLogDto(anAuditLog());
    expect(Object.keys(dto).sort()).toEqual(
      ['id', 'actorId', 'action', 'entityType', 'entityId', 'before', 'after', 'metadata', 'createdAt'].sort(),
    );
  });

  it('carries a null actorId through as null (deleted actor)', () => {
    const dto = toAuditLogDto(anAuditLog({ actorId: null }));
    expect(dto.actorId).toBeNull();
  });

  it('carries before/after/metadata through unchanged', () => {
    const dto = toAuditLogDto(anAuditLog());
    expect(dto.before).toEqual({ status: 'PENDING' });
    expect(dto.after).toEqual({ status: 'PUBLISHED' });
    expect(dto.metadata).toBeNull();
  });
});
