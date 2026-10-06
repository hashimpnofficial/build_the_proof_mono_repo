import { describe, expect, it } from 'vitest';
import { objectIdParam } from '@/modules/file/file.schema.js';

describe('objectIdParam', () => {
  it('accepts a valid uuid', () => {
    expect(objectIdParam.safeParse({ objectId: '9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b' }).success).toBe(true);
  });

  it('rejects a non-uuid', () => {
    expect(objectIdParam.safeParse({ objectId: 'not-a-uuid' }).success).toBe(false);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(
      objectIdParam.safeParse({ objectId: '9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b', extra: 'x' }).success,
    ).toBe(false);
  });
});
