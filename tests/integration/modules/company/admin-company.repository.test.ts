import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import * as companyRepo from '@/modules/company/company.repository.js';
import * as repo from '@/modules/company/admin-company.repository.js';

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
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "company_members", "companies", "users" RESTART IDENTITY CASCADE;');
});

let companySeq = 0;
async function seedCompany(overrides: Partial<{ displayName: string; legalName: string; verificationStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED'; isSuspended: boolean; industry: 'RETAIL' | 'TECHNOLOGY' }> = {}) {
  companySeq += 1;
  return prisma.company.create({
    data: {
      legalName: overrides.legalName ?? `Test Co ${companySeq}`,
      displayName: overrides.displayName ?? `Test Co ${companySeq}`,
      slug: `test-co-${companySeq}`,
      verificationStatus: overrides.verificationStatus ?? 'UNVERIFIED',
      isSuspended: overrides.isSuspended ?? false,
      ...(overrides.industry ? { industry: overrides.industry } : {}),
    },
  });
}

describe('findManyForAdmin — filters', () => {
  it('AC-1: filters by verificationStatus (repeatable)', async () => {
    await seedCompany({ verificationStatus: 'UNVERIFIED' });
    const pending = await seedCompany({ verificationStatus: 'PENDING' });
    const verified = await seedCompany({ verificationStatus: 'VERIFIED' });

    const rows = await repo.findManyForAdmin(
      { verificationStatus: ['PENDING', 'VERIFIED'], sort: 'createdAt', order: 'desc', limit: 20 },
      prisma,
    );
    expect(rows.map((r) => r.id).sort()).toEqual([pending.id, verified.id].sort());
  });

  it('filters by isSuspended', async () => {
    await seedCompany({ isSuspended: false });
    const suspended = await seedCompany({ isSuspended: true });

    const rows = await repo.findManyForAdmin({ isSuspended: true, sort: 'createdAt', order: 'desc', limit: 20 }, prisma);
    expect(rows.map((r) => r.id)).toEqual([suspended.id]);
  });

  it('filters by industry', async () => {
    await seedCompany({ industry: 'TECHNOLOGY' });
    const retail = await seedCompany({ industry: 'RETAIL' });

    const rows = await repo.findManyForAdmin({ industry: 'RETAIL', sort: 'createdAt', order: 'desc', limit: 20 }, prisma);
    expect(rows.map((r) => r.id)).toEqual([retail.id]);
  });

  it('AC-3: trigram-matches "orbit" against "Orbit Commerce" (displayName)', async () => {
    const orbit = await seedCompany({ displayName: 'Orbit Commerce', legalName: 'Orbit Commerce Pvt Ltd' });
    await seedCompany({ displayName: 'Acme Corp', legalName: 'Acme Corporation' });

    const rows = await repo.findManyForAdmin({ q: 'orbit', sort: 'createdAt', order: 'desc', limit: 20 }, prisma);
    expect(rows.map((r) => r.id)).toEqual([orbit.id]);
  });

  it('matches on legalName as well as displayName', async () => {
    const target = await seedCompany({ displayName: 'Orbit', legalName: 'Something Legal Pvt Ltd' });
    await seedCompany({ displayName: 'Unrelated', legalName: 'Totally Different' });

    const rows = await repo.findManyForAdmin({ q: 'something legal', sort: 'createdAt', order: 'desc', limit: 20 }, prisma);
    expect(rows.map((r) => r.id)).toEqual([target.id]);
  });

});

describe('findManyForAdmin — sorting and cursor pagination', () => {
  it(
    'AC-5: 500 companies paginated at limit=20 — consistent cursor paging, no duplicates, no gaps',
    async () => {
      // A single bulk insert, not 500 sequential creates — and, deliberately,
      // it also stresses the cursor's id tiebreak: many rows land on the same
      // (or a near-identical) createdAt from one statement, so correctness
      // here depends on the (createdAt, id) composite order, not createdAt alone.
      await prisma.company.createMany({
        data: Array.from({ length: 500 }, (_, i) => ({
          legalName: `Bulk Co ${i}`,
          displayName: `Bulk Co ${i}`,
          slug: `admin-bulk-${i}`,
        })),
      });
      const seeded = (await prisma.company.findMany({ where: { slug: { startsWith: 'admin-bulk-' } }, select: { id: true } })).map(
        (c) => c.id,
      );
      expect(seeded).toHaveLength(500);

      const seen: string[] = [];
      let cursor: { sortValue: string; id: string } | undefined;
      for (let page = 0; page < 50; page++) {
        const rows = await repo.findManyForAdmin(
          { sort: 'createdAt', order: 'desc', limit: 20, ...(cursor ? { cursor } : {}) },
          prisma,
        );
        if (rows.length === 0) break;
        seen.push(...rows.map((r) => r.id));
        const last = rows[rows.length - 1]!;
        cursor = { sortValue: last.createdAt.toISOString(), id: last.id };
        if (rows.length < 20) break;
      }

      expect(seen).toHaveLength(500);
      expect(new Set(seen).size).toBe(500); // no duplicates
      expect(seen.sort()).toEqual([...seeded].sort()); // no gaps
    },
    30_000,
  );

  it('sorts by displayName ascending with stable id tiebreak', async () => {
    const b = await seedCompany({ displayName: 'Bravo' });
    const a = await seedCompany({ displayName: 'Alpha' });
    const c = await seedCompany({ displayName: 'Charlie' });

    const rows = await repo.findManyForAdmin({ sort: 'displayName', order: 'asc', limit: 20 }, prisma);
    expect(rows.map((r) => r.id)).toEqual([a.id, b.id, c.id]);
  });

  it('paginates displayName sort correctly across a cursor boundary', async () => {
    const a = await seedCompany({ displayName: 'Alpha' });
    const b = await seedCompany({ displayName: 'Bravo' });
    const c = await seedCompany({ displayName: 'Charlie' });

    const first = await repo.findManyForAdmin({ sort: 'displayName', order: 'asc', limit: 2 }, prisma);
    expect(first.map((r) => r.id)).toEqual([a.id, b.id]);

    const lastRow = first[first.length - 1]!;
    const second = await repo.findManyForAdmin(
      { sort: 'displayName', order: 'asc', limit: 2, cursor: { sortValue: lastRow.displayName, id: lastRow.id } },
      prisma,
    );
    expect(second.map((r) => r.id)).toEqual([c.id]);
  });
});

describe('findManyForAdmin — derived data', () => {
  it('includes an active-member count and the OWNER as owner candidate', async () => {
    const owner = await prisma.user.create({ data: { email: 'owner@example.com', displayName: 'Owner' } });
    const recruiter = await prisma.user.create({ data: { email: 'recruiter@example.com', displayName: 'Recruiter' } });
    const company = await companyRepo.create(
      { legalName: 'Test', displayName: 'Test', slug: 'test-owner-co' },
      prisma,
    );
    await companyRepo.addOwner(company.id, owner.id, prisma);
    await prisma.companyMember.create({ data: { companyId: company.id, userId: recruiter.id, role: 'RECRUITER' } });

    const [row] = await repo.findManyForAdmin({ sort: 'createdAt', order: 'desc', limit: 20 }, prisma);
    expect(row!._count.members).toBe(2);
    expect(row!.members).toHaveLength(1);
    expect(row!.members[0]!.user.id).toBe(owner.id);
  });

  it('excludes REMOVED members from the count', async () => {
    const owner = await prisma.user.create({ data: { email: 'owner2@example.com', displayName: 'Owner' } });
    const removed = await prisma.user.create({ data: { email: 'removed@example.com', displayName: 'Removed' } });
    const company = await companyRepo.create({ legalName: 'Test', displayName: 'Test', slug: 'test-owner-co-2' }, prisma);
    await companyRepo.addOwner(company.id, owner.id, prisma);
    await prisma.companyMember.create({
      data: { companyId: company.id, userId: removed.id, role: 'VIEWER', status: 'REMOVED' },
    });

    const [row] = await repo.findManyForAdmin({ sort: 'createdAt', order: 'desc', limit: 20 }, prisma);
    expect(row!._count.members).toBe(1);
  });
});
