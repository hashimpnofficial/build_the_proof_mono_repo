import { describe, expect, it } from 'vitest';
import {
  countryCode,
  currencyCode,
  email,
  futureDate,
  hexColor,
  httpsUrl,
  isoDate,
  longText,
  markdownText,
  password,
  pastOrPresentDate,
  positiveInt,
  shortText,
  slug,
  uuid,
} from '@/lib/validators.js';

describe('email', () => {
  it('accepts a valid address and lowercases + trims it', () => {
    expect(email.parse('  Aisha@Example.com  ')).toBe('aisha@example.com');
  });

  it('rejects a malformed address', () => {
    expect(email.safeParse('not-an-email').success).toBe(false);
  });

  it('rejects an address over 254 characters', () => {
    const long = `${'a'.repeat(250)}@b.com`;
    expect(email.safeParse(long).success).toBe(false);
  });
});

describe('password', () => {
  it('accepts an 8-character password (lower boundary)', () => {
    expect(password.safeParse('aB1!5678').success).toBe(true);
  });

  it('rejects a 7-character password', () => {
    expect(password.safeParse('aB1!567').success).toBe(false);
  });

  it('accepts a 128-character password (upper boundary)', () => {
    expect(password.safeParse('aB1!' + 'a'.repeat(124)).success).toBe(true);
  });

  it('rejects a 129-character password', () => {
    expect(password.safeParse('a'.repeat(129)).success).toBe(false);
  });
});

describe('shortText', () => {
  it('trims before checking min length, so whitespace-only fails', () => {
    expect(shortText(10).safeParse('   ').success).toBe(false);
  });

  it('rejects text over the max', () => {
    expect(shortText(5).safeParse('123456').success).toBe(false);
  });

  it('accepts text within bounds', () => {
    expect(shortText(5).safeParse('ok').success).toBe(true);
  });
});

describe('longText', () => {
  it('accepts an empty string (0 is a valid lower bound)', () => {
    expect(longText(10).safeParse('').success).toBe(true);
  });

  it('trims before checking the max', () => {
    const result = longText(5).safeParse('  ok  ');
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toBe('ok');
  });

  it('rejects text over the max', () => {
    expect(longText(5).safeParse('123456').success).toBe(false);
  });
});

describe('markdownText', () => {
  it('accepts plain markdown text', () => {
    expect(markdownText(100).safeParse('**bold** and _italic_').success).toBe(true);
  });

  it('preserves script text for escaped rendering', () => {
    const result = markdownText(100).safeParse('<script>alert(1)</script>');
    expect(result.success).toBe(true);
  });

  it.each(['Array<string>', 'Record<string, unknown>', 'git checkout <branch-name>', '<script>alert(1)</script>', '<b>bold</b>'])('preserves code and HTML as inert text: %s', value => {
    expect(markdownText(100).parse(value)).toBe(value);
  });

  it('rejects text over the max', () => {
    expect(markdownText(5).safeParse('123456').success).toBe(false);
  });

  it('trims before checking the max', () => {
    expect(markdownText(5).safeParse('  ok  ').success).toBe(true);
  });
});

describe('uuid', () => {
  it('accepts a valid v4 UUID', () => {
    expect(uuid.safeParse('9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b').success).toBe(true);
  });

  it('rejects a non-UUID string', () => {
    expect(uuid.safeParse('not-a-uuid').success).toBe(false);
  });
});

describe('httpsUrl', () => {
  it('accepts a valid https URL', () => {
    expect(httpsUrl.safeParse('https://example.com/path').success).toBe(true);
  });

  it.each(['http://example.com', 'javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd'])(
    'rejects "%s" (non-https scheme)',
    (url) => {
      expect(httpsUrl.safeParse(url).success).toBe(false);
    },
  );

  it('rejects a URL over 500 characters', () => {
    const long = `https://example.com/${'a'.repeat(500)}`;
    expect(httpsUrl.safeParse(long).success).toBe(false);
  });
});

describe('slug', () => {
  it('accepts a valid slug', () => {
    expect(slug.safeParse('build-the-proof').success).toBe(true);
  });

  it.each(['Has-Capitals', 'has_underscore', 'has space', '-leading-dash', 'trailing-dash-'])(
    'rejects "%s"',
    (value) => {
      expect(slug.safeParse(value).success).toBe(false);
    },
  );

  it('rejects a slug over 80 characters', () => {
    expect(slug.safeParse('a'.repeat(81)).success).toBe(false);
  });
});

describe('isoDate', () => {
  it('coerces a valid ISO 8601 string to a Date', () => {
    const result = isoDate.safeParse('2026-08-06T10:30:00.000Z');
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toBeInstanceOf(Date);
  });

  it('rejects a non-date string', () => {
    expect(isoDate.safeParse('not-a-date').success).toBe(false);
  });
});

describe('futureDate', () => {
  it('accepts a date in the future', () => {
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    expect(futureDate.safeParse(nextYear.toISOString()).success).toBe(true);
  });

  it('rejects a date in the past', () => {
    expect(futureDate.safeParse('2020-01-01T00:00:00.000Z').success).toBe(false);
  });
});

describe('pastOrPresentDate', () => {
  it('accepts a date in the past', () => {
    expect(pastOrPresentDate.safeParse('2020-01-01T00:00:00.000Z').success).toBe(true);
  });

  it('rejects a date in the future', () => {
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    expect(pastOrPresentDate.safeParse(nextYear.toISOString()).success).toBe(false);
  });
});

describe('hexColor', () => {
  it('accepts a valid 6-digit hex color', () => {
    expect(hexColor.safeParse('#a1B2c3').success).toBe(true);
  });

  it.each(['a1B2c3', '#a1B2', '#gggggg', '#a1b2c3d4'])('rejects "%s"', (value) => {
    expect(hexColor.safeParse(value).success).toBe(false);
  });
});

describe('countryCode', () => {
  it('accepts and uppercases a 2-letter code', () => {
    const result = countryCode.safeParse('us');
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toBe('US');
  });

  it('rejects a code that is not exactly 2 characters', () => {
    expect(countryCode.safeParse('USA').success).toBe(false);
  });
});

describe('currencyCode', () => {
  it('accepts and uppercases a 3-letter code', () => {
    const result = currencyCode.safeParse('usd');
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toBe('USD');
  });

  it('rejects a code that is not exactly 3 characters', () => {
    expect(currencyCode.safeParse('US').success).toBe(false);
  });
});

describe('positiveInt', () => {
  it('accepts 1 (lower boundary)', () => {
    expect(positiveInt.safeParse(1).success).toBe(true);
  });

  it('rejects 0', () => {
    expect(positiveInt.safeParse(0).success).toBe(false);
  });

  it('rejects a non-integer', () => {
    expect(positiveInt.safeParse(1.5).success).toBe(false);
  });

  it('rejects a negative number', () => {
    expect(positiveInt.safeParse(-1).success).toBe(false);
  });
});
