import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import * as repo from '@/modules/skill/skill.repository.js';

let db: TestDatabase;
let prisma: PrismaClient;

beforeAll(async () => {
  db = await startTestDatabase();
  prisma = db.prisma;
}, 120_000);

afterAll(async () => {
  await stopTestDatabase(db);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "skills", "skill_categories" RESTART IDENTITY CASCADE;');
});

async function seedCategory(overrides: Partial<{ slug: string; name: string; sortOrder: number; isActive: boolean }> = {}) {
  return prisma.skillCategory.create({
    data: {
      slug: overrides.slug ?? 'programming',
      name: overrides.name ?? 'Programming',
      colorToken: 'blue',
      sortOrder: overrides.sortOrder ?? 0,
      isActive: overrides.isActive ?? true,
    },
  });
}

async function seedSkill(categoryId: string, overrides: Partial<{ slug: string; name: string; isActive: boolean }> = {}) {
  return prisma.skill.create({
    data: {
      slug: overrides.slug ?? 'typescript',
      name: overrides.name ?? 'TypeScript',
      categoryId,
      isActive: overrides.isActive ?? true,
    },
  });
}

describe('findActiveCategories', () => {
  it('returns only active categories, ordered by sortOrder then name', async () => {
    await seedCategory({ slug: 'finance', name: 'Finance', sortOrder: 2 });
    await seedCategory({ slug: 'marketing', name: 'Marketing', sortOrder: 1 });
    await seedCategory({ slug: 'archived', name: 'Archived', sortOrder: 0, isActive: false });

    const categories = await repo.findActiveCategories(prisma);

    expect(categories.map((c) => c.slug)).toEqual(['marketing', 'finance']);
  });
});

describe('findActiveSkills', () => {
  it('excludes inactive skills', async () => {
    const category = await seedCategory();
    await seedSkill(category.id, { slug: 'react', name: 'React' });
    await seedSkill(category.id, { slug: 'old-framework', name: 'Old Framework', isActive: false });

    const skills = await repo.findActiveSkills({ limit: 20 }, prisma);

    expect(skills.map((s) => s.slug)).toEqual(['react']);
  });

  it('filters by categoryId', async () => {
    const programming = await seedCategory({ slug: 'programming', name: 'Programming' });
    const finance = await seedCategory({ slug: 'finance', name: 'Finance', sortOrder: 1 });
    await seedSkill(programming.id, { slug: 'react', name: 'React' });
    await seedSkill(finance.id, { slug: 'excel', name: 'Excel' });

    const skills = await repo.findActiveSkills({ categoryId: finance.id, limit: 20 }, prisma);

    expect(skills.map((s) => s.slug)).toEqual(['excel']);
  });

  it('matches a substring query case-insensitively (trigram-backed)', async () => {
    const category = await seedCategory();
    await seedSkill(category.id, { slug: 'nextjs', name: 'Next.js' });
    await seedSkill(category.id, { slug: 'react', name: 'React' });

    const skills = await repo.findActiveSkills({ q: 'next', limit: 20 }, prisma);

    expect(skills.map((s) => s.slug)).toEqual(['nextjs']);
  });

  it('orders by name then id, and keyset-paginates via cursor', async () => {
    const category = await seedCategory();
    await seedSkill(category.id, { slug: 'zebra', name: 'Zebra' });
    await seedSkill(category.id, { slug: 'apple', name: 'Apple' });
    await seedSkill(category.id, { slug: 'mango', name: 'Mango' });

    const firstPage = await repo.findActiveSkills({ limit: 2 }, prisma);
    expect(firstPage.map((s) => s.slug)).toEqual(['apple', 'mango']);

    const lastItem = firstPage[firstPage.length - 1]!;
    const secondPage = await repo.findActiveSkills(
      { limit: 2, cursor: { name: lastItem.name, id: lastItem.id } },
      prisma,
    );
    expect(secondPage.map((s) => s.slug)).toEqual(['zebra']);
  });
});

describe('findActiveByIds', () => {
  it('returns only the active skills among the given ids, omitting unknown/inactive ones', async () => {
    const category = await seedCategory();
    const active = await seedSkill(category.id, { slug: 'react', name: 'React' });
    const inactive = await seedSkill(category.id, { slug: 'old', name: 'Old', isActive: false });

    const found = await repo.findActiveByIds(
      [active.id, inactive.id, '00000000-0000-0000-0000-000000000000'],
      prisma,
    );

    expect(found.map((s) => s.id)).toEqual([active.id]);
  });
});

describe('deactivateSkill / deactivateCategory', () => {
  it('deactivateSkill sets isActive=false without deleting the row', async () => {
    const category = await seedCategory();
    const skill = await seedSkill(category.id);

    const deactivated = await repo.deactivateSkill(skill.id, prisma);
    expect(deactivated.isActive).toBe(false);

    const stillThere = await prisma.skill.findUnique({ where: { id: skill.id } });
    expect(stillThere).not.toBeNull();
  });

  it('deactivateCategory sets isActive=false without deleting the row', async () => {
    const category = await seedCategory();

    const deactivated = await repo.deactivateCategory(category.id, prisma);
    expect(deactivated.isActive).toBe(false);

    const stillThere = await prisma.skillCategory.findUnique({ where: { id: category.id } });
    expect(stillThere).not.toBeNull();
  });

  it('exposes no delete() method for either model', () => {
    expect((repo as Record<string, unknown>).deleteSkill).toBeUndefined();
    expect((repo as Record<string, unknown>).deleteCategory).toBeUndefined();
  });
});
