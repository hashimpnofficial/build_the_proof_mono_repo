import { describe, expect, it } from 'vitest';
import { listAuditLogsQuery } from '@/modules/audit/audit.schema.js';

describe('listAuditLogsQuery', () => {
  it('accepts an empty query, defaulting limit to 20', () => {
    const result = listAuditLogsQuery.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.limit).toBe(20);
    }
  });

  const validEntityId = '9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b';

  it('accepts entityType and entityId together', () => {
    const result = listAuditLogsQuery.safeParse({ entityType: 'Company', entityId: validEntityId });
    expect(result.success).toBe(true);
  });

  it('rejects entityType without entityId', () => {
    expect(listAuditLogsQuery.safeParse({ entityType: 'Company' }).success).toBe(false);
  });

  it('rejects entityId without entityType', () => {
    expect(listAuditLogsQuery.safeParse({ entityId: validEntityId }).success).toBe(false);
  });

  it('rejects limit above 100', () => {
    expect(listAuditLogsQuery.safeParse({ limit: '101' }).success).toBe(false);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(listAuditLogsQuery.safeParse({ action: 'x.y' }).success).toBe(false);
  });
});
