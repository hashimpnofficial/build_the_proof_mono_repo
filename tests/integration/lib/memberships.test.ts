import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../fixtures/test-db.js';
import { findActiveMemberships } from '@/lib/memberships.js';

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
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "company_members", "companies", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
});

async function seedUser(email: string) {
  return prisma.user.create({ data: { email, displayName: 'Test User' } });
}

let companySeq = 0;
async function seedCompany() {
  companySeq += 1;
  return prisma.company.create({
    data: { legalName: `Test Co ${companySeq}`, displayName: `Test Co ${companySeq}`, slug: `test-co-${companySeq}` },
  });
}

describe('findActiveMemberships', () => {
  it('returns companyId and role for each ACTIVE membership', async () => {
    const user = await seedUser('member@example.com');
    const companyA = await seedCompany();
    const companyB = await seedCompany();
    await prisma.companyMember.create({ data: { userId: user.id, companyId: companyA.id, role: 'RECRUITER' } });
    await prisma.companyMember.create({ data: { userId: user.id, companyId: companyB.id, role: 'OWNER' } });

    const result = await findActiveMemberships(user.id, prisma);
    expect(result).toHaveLength(2);
    expect(result).toEqual(
      expect.arrayContaining([
        { companyId: companyA.id, role: 'RECRUITER' },
        { companyId: companyB.id, role: 'OWNER' },
      ]),
    );
  });

  it('excludes REMOVED memberships', async () => {
    const user = await seedUser('removed@example.com');
    const company = await seedCompany();
    await prisma.companyMember.create({
      data: { userId: user.id, companyId: company.id, role: 'VIEWER', status: 'REMOVED' },
    });

    const result = await findActiveMemberships(user.id, prisma);
    expect(result).toEqual([]);
  });

  it('returns an empty array for a user with no memberships', async () => {
    const user = await seedUser('lonely@example.com');
    const result = await findActiveMemberships(user.id, prisma);
    expect(result).toEqual([]);
  });

  it('returns memberships only for the requested user', async () => {
    const userA = await seedUser('a@example.com');
    const userB = await seedUser('b@example.com');
    const company = await seedCompany();
    await prisma.companyMember.create({ data: { userId: userA.id, companyId: company.id, role: 'ADMIN' } });

    expect(await findActiveMemberships(userB.id, prisma)).toEqual([]);
    expect(await findActiveMemberships(userA.id, prisma)).toEqual([{ companyId: company.id, role: 'ADMIN' }]);
  });
});
