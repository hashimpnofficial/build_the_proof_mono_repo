import { describe, expect, it } from 'vitest';
import { parseDurationSeconds } from '@/lib/duration.js';

describe('parseDurationSeconds', () => {
  it.each([
    ['15m', 900],
    ['30d', 30 * 86400],
    ['1h', 3600],
    ['45s', 45],
    ['0s', 0],
    ['900', 900],
  ])('parses "%s" to %i seconds', (input, expected) => {
    expect(parseDurationSeconds(input)).toBe(expected);
  });

  it('throws on an unrecognized unit', () => {
    expect(() => parseDurationSeconds('15x')).toThrow();
  });

  it('throws on a non-numeric string', () => {
    expect(() => parseDurationSeconds('soon')).toThrow();
  });

  it('throws on an empty string', () => {
    expect(() => parseDurationSeconds('')).toThrow();
  });

  it('throws on a negative duration', () => {
    expect(() => parseDurationSeconds('-5m')).toThrow();
  });
});
