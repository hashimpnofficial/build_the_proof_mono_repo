import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../fixtures/test-db.js';

let db: TestDatabase;
let prisma: PrismaClient;
let SKILL_TAXONOMY: typeof import('../../../prisma/seed.js').SKILL_TAXONOMY;
let seedSkillTaxonomy: typeof import('../../../prisma/seed.js').seedSkillTaxonomy;

beforeAll(async () => {
  db = await startTestDatabase();
  prisma = db.prisma;
  // seedSkillTaxonomy uses lib/prisma.js's module-level singleton, which reads
  // DATABASE_URL at construction time — so the env var must be set before this
  // dynamic import, same pattern as the other real-Postgres e2e tests.
  process.env.DATABASE_URL = db.databaseUrl;
  ({ SKILL_TAXONOMY, seedSkillTaxonomy } = await import('../../../prisma/seed.js'));
}, 120_000);

afterAll(async () => {
  await stopTestDatabase(db);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "skills", "skill_categories" RESTART IDENTITY CASCADE;');
});

describe('seedSkillTaxonomy', () => {
  it('AC-1: creates exactly the 3 launch categories', async () => {
    await seedSkillTaxonomy();

    const categories = await prisma.skillCategory.findMany();
    expect(categories.map((c) => c.slug).sort()).toEqual(['finance', 'marketing', 'programming']);
  });

  it('creates every seeded skill, correctly linked to its category', async () => {
    await seedSkillTaxonomy();

    const programming = await prisma.skillCategory.findUniqueOrThrow({ where: { slug: 'programming' } });
    const skills = await prisma.skill.findMany({ where: { categoryId: programming.id } });
    expect(skills.map((s) => s.name).sort()).toEqual(
      ['APIs', 'Data Structures', 'Next.js', 'Node.js', 'React', 'SQL', 'Testing', 'TypeScript'].sort(),
    );
  });

  it('AC-5: re-running the seed is idempotent — no duplicates, via upsert on the natural key', async () => {
    await seedSkillTaxonomy();
    await seedSkillTaxonomy();

    const categories = await prisma.skillCategory.findMany();
    expect(categories).toHaveLength(SKILL_TAXONOMY.length);

    const totalSeededSkills = SKILL_TAXONOMY.reduce((sum, c) => sum + c.skills.length, 0);
    const skills = await prisma.skill.findMany();
    expect(skills).toHaveLength(totalSeededSkills);
  });
});
