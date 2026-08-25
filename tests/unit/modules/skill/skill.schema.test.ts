import { describe, expect, it } from 'vitest';
import { listSkillsQuery } from '@/modules/skill/skill.schema.js';

describe('listSkillsQuery', () => {
  it('accepts an empty query, defaulting limit to 20', () => {
    const result = listSkillsQuery.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.limit).toBe(20);
      expect(result.data.categoryId).toBeUndefined();
      expect(result.data.q).toBeUndefined();
      expect(result.data.cursor).toBeUndefined();
    }
  });

  it('accepts a valid categoryId, q, limit, cursor', () => {
    const result = listSkillsQuery.safeParse({
      categoryId: '9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b',
      q: 'next',
      limit: '10',
      cursor: 'eyJhIjoxfQ',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.limit).toBe(10);
    }
  });

  it('rejects a non-uuid categoryId', () => {
    expect(listSkillsQuery.safeParse({ categoryId: 'not-a-uuid' }).success).toBe(false);
  });

  it('rejects a q shorter than 2 characters', () => {
    expect(listSkillsQuery.safeParse({ q: 'x' }).success).toBe(false);
  });

  it('accepts a q of exactly 2 characters', () => {
    expect(listSkillsQuery.safeParse({ q: 'xy' }).success).toBe(true);
  });

  it('rejects limit above 100', () => {
    expect(listSkillsQuery.safeParse({ limit: '101' }).success).toBe(false);
  });

  it('rejects limit below 1', () => {
    expect(listSkillsQuery.safeParse({ limit: '0' }).success).toBe(false);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(listSkillsQuery.safeParse({ sort: 'name' }).success).toBe(false);
  });
});
