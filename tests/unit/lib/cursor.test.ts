import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor } from '@/lib/cursor.js';
import { BadRequestError } from '@/lib/errors.js';

interface SkillCursor {
  name: string;
  id: string;
}

describe('encodeCursor / decodeCursor', () => {
  it('round-trips an arbitrary JSON-serializable value', () => {
    const value: SkillCursor = { name: 'React', id: '9f1c8b2e-0000-4000-8000-000000000000' };
    const cursor = encodeCursor(value);
    expect(decodeCursor<SkillCursor>(cursor)).toEqual(value);
  });

  it('produces an opaque base64url string, not readable JSON', () => {
    const cursor = encodeCursor({ name: 'React', id: 'x' });
    expect(cursor).not.toContain('{');
    expect(cursor).not.toContain('"');
  });

  it('throws BadRequestError with code INVALID_CURSOR for a garbage string', () => {
    expect(() => decodeCursor('not-valid-base64url-json')).toThrow(BadRequestError);
    try {
      decodeCursor('not-valid-base64url-json');
      throw new Error('expected decodeCursor to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestError);
      expect((err as BadRequestError).code).toBe('INVALID_CURSOR');
    }
  });

  it('throws INVALID_CURSOR when the decoded value is not a JSON object', () => {
    const cursorEncodingAnArray = encodeCursor(['not', 'an', 'object'] as unknown as SkillCursor);
    expect(() => decodeCursor(cursorEncodingAnArray)).toThrow(BadRequestError);
  });
});
