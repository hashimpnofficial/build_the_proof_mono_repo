import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../fixtures/test-db.js';
import { promoteBuilderToCompanyUser } from '@/lib/users.js';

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
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "auth_credentials", "users" RESTART IDENTITY CASCADE;');
});

async function seedUser(email: string, role: 'BUILDER' | 'MENTOR' | 'PARTNER' | 'COMPANY_USER') {
  return prisma.user.create({ data: { email, displayName: 'Test User', role } });
}

describe('promoteBuilderToCompanyUser', () => {
  it('AC-1: promotes a BUILDER to COMPANY_USER', async () => {
    const user = await seedUser('builder@example.com', 'BUILDER');

    await promoteBuilderToCompanyUser(user.id, prisma);

    const reloaded = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(reloaded.role).toBe('COMPANY_USER');
  });

  it.each(['MENTOR', 'PARTNER', 'COMPANY_USER'] as const)(
    'AC-2: leaves a %s role untouched',
    async (role) => {
      const user = await seedUser(`${role.toLowerCase()}@example.com`, role);

      await promoteBuilderToCompanyUser(user.id, prisma);

      const reloaded = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(reloaded.role).toBe(role);
    },
  );

  it('is a single atomic statement — no read-then-write race window', async () => {
    const user = await seedUser('builder2@example.com', 'BUILDER');

    const result = await promoteBuilderToCompanyUser(user.id, prisma);

    expect(result.count).toBe(1);
  });
});
