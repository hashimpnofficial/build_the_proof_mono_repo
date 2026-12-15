import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Skill, SkillCategory } from '@prisma/client';

vi.mock('@/modules/skill/skill.repository.js', () => ({
  findActiveCategories: vi.fn(),
  findActiveSkills: vi.fn(),
  findActiveByIds: vi.fn(),
  deactivateSkill: vi.fn(),
  deactivateCategory: vi.fn(),
  findCategoryBySlug: vi.fn(),
  createCategory: vi.fn(),
}));

const repo = await import('@/modules/skill/skill.repository.js');
const { listCategories, listSkills, validateSkillIds, createCategory, customCategorySlug } = await import('@/modules/skill/skill.service.js');
const { Prisma } = await import('@prisma/client');
const { encodeCursor } = await import('@/lib/cursor.js');

function aCategory(overrides: Partial<SkillCategory> = {}): SkillCategory {
  return {
    id: 'cat-1',
    slug: 'programming',
    name: 'Programming',
    description: null,
    colorToken: 'blue',
    sortOrder: 0,
    isActive: true,
    ...overrides,
  };
}

function aSkill(overrides: Partial<Skill> = {}): Skill {
  return {
    id: 'skill-1',
    slug: 'typescript',
    name: 'TypeScript',
    categoryId: 'cat-1',
    isActive: true,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('listCategories', () => {
  it('AC-1: returns the mapped categories from the repository', async () => {
    vi.mocked(repo.findActiveCategories).mockResolvedValue([
      aCategory({ id: 'cat-1', slug: 'marketing' }),
      aCategory({ id: 'cat-2', slug: 'programming' }),
      aCategory({ id: 'cat-3', slug: 'finance' }),
    ]);

    const categories = await listCategories();

    expect(categories).toHaveLength(3);
    expect(categories.map((c) => c.slug)).toEqual(['marketing', 'programming', 'finance']);
    expect('isActive' in categories[0]!).toBe(false);
  });
});

describe('listSkills', () => {
  it('returns hasMore=false and nextCursor=null when the page is not full', async () => {
    vi.mocked(repo.findActiveSkills).mockResolvedValue([aSkill()]);

    const page = await listSkills({ limit: 20 });

    expect(page.skills).toHaveLength(1);
    expect(page.hasMore).toBe(false);
    expect(page.nextCursor).toBeNull();
    expect(repo.findActiveSkills).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 21 }),
    );
  });

  it('returns hasMore=true and a usable nextCursor when more rows exist than the limit', async () => {
    vi.mocked(repo.findActiveSkills).mockResolvedValue([
      aSkill({ id: 'a', name: 'Apple' }),
      aSkill({ id: 'b', name: 'Banana' }),
      aSkill({ id: 'c', name: 'Cherry' }), // the extra row proving there's more
    ]);

    const page = await listSkills({ limit: 2 });

    expect(page.skills).toHaveLength(2);
    expect(page.skills.map((s) => s.id)).toEqual(['a', 'b']);
    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).not.toBeNull();
  });

  it('decodes an incoming cursor and passes it to the repository', async () => {
    vi.mocked(repo.findActiveSkills).mockResolvedValue([]);
    const cursor = encodeCursor({ name: 'Apple', id: 'a' });

    await listSkills({ limit: 20, cursor });

    expect(repo.findActiveSkills).toHaveBeenCalledWith(
      expect.objectContaining({ cursor: { name: 'Apple', id: 'a' } }),
    );
  });

  it('passes categoryId and q through to the repository', async () => {
    vi.mocked(repo.findActiveSkills).mockResolvedValue([]);

    await listSkills({ limit: 20, categoryId: 'cat-1', q: 'next' });

    expect(repo.findActiveSkills).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: 'cat-1', q: 'next' }),
    );
  });
});

describe('createCategory', () => {
  it('slugs typed names so case, spacing and punctuation do not make a new field', () => {
    expect(customCategorySlug('UI/UX  Design')).toBe('ui-ux-design');
    expect(customCategorySlug(' ui ux design ')).toBe('ui-ux-design');
    expect(customCategorySlug('!!!')).toBe('');
  });

  it('creates a new field with a tidied name', async () => {
    vi.mocked(repo.findCategoryBySlug).mockResolvedValue(null);
    vi.mocked(repo.createCategory).mockResolvedValue(aCategory({ id: 'new', slug: 'data-science', name: 'Data Science', colorToken: 'slate', sortOrder: 100 }));

    const result = await createCategory({ name: '  Data   Science ' });

    expect(repo.createCategory).toHaveBeenCalledWith({ slug: 'data-science', name: 'Data Science' });
    expect(result).toMatchObject({ created: true, category: { id: 'new', name: 'Data Science' } });
  });

  it('returns the existing field when the slug matches, instead of a duplicate', async () => {
    vi.mocked(repo.findCategoryBySlug).mockResolvedValue(aCategory({ id: 'cat-1', slug: 'programming' }));

    const result = await createCategory({ name: 'PROGRAMMING' });

    expect(repo.createCategory).not.toHaveBeenCalled();
    expect(result).toMatchObject({ created: false, category: { id: 'cat-1' } });
  });

  it('refuses a field an admin deactivated', async () => {
    vi.mocked(repo.findCategoryBySlug).mockResolvedValue(aCategory({ isActive: false }));

    await expect(createCategory({ name: 'Programming' })).rejects.toMatchObject({ code: 'CATEGORY_NOT_AVAILABLE' });
  });

  it('refuses a name with nothing to slug', async () => {
    await expect(createCategory({ name: '***' })).rejects.toMatchObject({ code: 'INVALID_SKILL_CATEGORY' });
    expect(repo.findCategoryBySlug).not.toHaveBeenCalled();
  });

  it('returns the winner when two people add the same field at once', async () => {
    vi.mocked(repo.findCategoryBySlug)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(aCategory({ id: 'winner', slug: 'data-science' }));
    vi.mocked(repo.createCategory).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'test' }),
    );

    const result = await createCategory({ name: 'Data Science' });

    expect(result).toMatchObject({ created: false, category: { id: 'winner' } });
  });
});

describe('validateSkillIds', () => {
  it('AC-2: throws 422 REFERENCED_ENTITY_NOT_FOUND with details.unknownIds for ids that do not resolve', async () => {
    vi.mocked(repo.findActiveByIds).mockResolvedValue([aSkill({ id: 'valid-id' })]);

    await expect(validateSkillIds(['valid-id', 'nonexistent-id'])).rejects.toMatchObject({
      code: 'REFERENCED_ENTITY_NOT_FOUND',
      details: { unknownIds: ['nonexistent-id'] },
    });
  });

  it('resolves without error when every id is active', async () => {
    vi.mocked(repo.findActiveByIds).mockResolvedValue([aSkill({ id: 'a' }), aSkill({ id: 'b' })]);

    await expect(validateSkillIds(['a', 'b'])).resolves.toBeUndefined();
  });

  it('is a no-op for an empty list — no repository call', async () => {
    await validateSkillIds([]);
    expect(repo.findActiveByIds).not.toHaveBeenCalled();
  });

  it('dedupes ids before checking, but still reports each unknown id once', async () => {
    vi.mocked(repo.findActiveByIds).mockResolvedValue([]);

    await expect(validateSkillIds(['x', 'x'])).rejects.toMatchObject({
      details: { unknownIds: ['x'] },
    });
  });
});
