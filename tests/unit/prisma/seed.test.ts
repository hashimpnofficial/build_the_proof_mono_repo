import { describe, expect, it } from 'vitest';
import { assertSeedAllowed, slugify, SKILL_TAXONOMY } from '../../../prisma/seed.js';

describe('assertSeedAllowed', () => {
  it('throws when NODE_ENV is production', () => {
    expect(() => assertSeedAllowed('production')).toThrow(/production/i);
  });

  it('does not throw for development', () => {
    expect(() => assertSeedAllowed('development')).not.toThrow();
  });

  it('does not throw for test', () => {
    expect(() => assertSeedAllowed('test')).not.toThrow();
  });

  it('does not throw when NODE_ENV is unset', () => {
    expect(() => assertSeedAllowed(undefined)).not.toThrow();
  });
});

describe('slugify', () => {
  it('lowercases and hyphenates', () => {
    expect(slugify('Campaign Strategy')).toBe('campaign-strategy');
  });

  it('turns a dot into a hyphen, never a double hyphen', () => {
    expect(slugify('Next.js')).toBe('next-js');
    expect(slugify('Node.js')).toBe('node-js');
  });

  it('matches lib/validators.ts slug shape: lowercase, hyphenated, no leading/trailing hyphen', () => {
    for (const category of SKILL_TAXONOMY) {
      expect(category.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      for (const skill of category.skills) {
        expect(slugify(skill)).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      }
    }
  });
});

describe('SKILL_TAXONOMY', () => {
  it('AC-1: has exactly the 3 launch categories per migrations.md §5.1', () => {
    expect(SKILL_TAXONOMY.map((c) => c.slug).sort()).toEqual(['finance', 'marketing', 'programming']);
  });

  it('every category has a non-empty seeded skill list', () => {
    for (const category of SKILL_TAXONOMY) {
      expect(category.skills.length).toBeGreaterThan(0);
    }
  });

  it('AC-4 fixture: Programming includes Next.js, so the trigram q=next test has something to match', () => {
    const programming = SKILL_TAXONOMY.find((c) => c.slug === 'programming');
    expect(programming?.skills).toContain('Next.js');
  });

  it('no duplicate skill slugs across the whole taxonomy — skills.slug is globally unique', () => {
    const allSlugs = SKILL_TAXONOMY.flatMap((c) => c.skills.map(slugify));
    expect(new Set(allSlugs).size).toBe(allSlugs.length);
  });
});
