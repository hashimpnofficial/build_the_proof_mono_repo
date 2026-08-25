import { describe, expect, it } from 'vitest';
import { ok, okList } from '@/lib/response.js';

describe('ok', () => {
  it('wraps a single resource in { data }', () => {
    expect(ok({ id: '1', title: 'x' })).toEqual({ data: { id: '1', title: 'x' } });
  });

  it('envelope enforcer: throws if given an array (use okList instead)', () => {
    expect(() => ok([{ id: '1' }] as unknown as { id: string })).toThrow(/okList/);
  });
});

describe('okList', () => {
  it('wraps a collection in { data, meta }', () => {
    const result = okList([{ id: '1' }, { id: '2' }], { nextCursor: 'abc', hasMore: true });
    expect(result).toEqual({
      data: [{ id: '1' }, { id: '2' }],
      meta: { nextCursor: 'abc', hasMore: true },
    });
  });

  it('accepts an empty array', () => {
    expect(okList([], { nextCursor: null, hasMore: false })).toEqual({
      data: [],
      meta: { nextCursor: null, hasMore: false },
    });
  });

  it('envelope enforcer: throws if given a non-array (use ok instead)', () => {
    expect(() =>
      okList({ id: '1' } as unknown as unknown[], { nextCursor: null, hasMore: false }),
    ).toThrow(/ok\(/);
  });
});
