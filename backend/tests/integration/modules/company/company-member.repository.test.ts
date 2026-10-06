import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import * as companyRepo from '@/modules/company/company.repository.js';
import * as repo from '@/modules/company/company-member.repository.js';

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
    'TRUNCATE TABLE "company_members", "companies", "users" RESTART IDENTITY CASCADE;',
  );
});

let userSeq = 0;
async function seedUser() {
  userSeq += 1;
  return prisma.user.create({ data: { email: `user${userSeq}@example.com`, displayName: `User ${userSeq}` } });
}

let companySeq = 0;
async function seedCompanyWithOwner(ownerId: string) {
  companySeq += 1;
  const company = await companyRepo.create(
    { legalName: `Test Co ${companySeq}`, displayName: `Test Co ${companySeq}`, slug: `test-co-${companySeq}` },
    prisma,
  );
  await companyRepo.addOwner(company.id, ownerId, prisma);
  return company;
}

describe('findManyByCompanyId', () => {
  it('filters by status and role, defaulting nothing implicitly', async () => {
    const owner = await seedUser();
    const recruiter = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    await prisma.companyMember.create({ data: { companyId: company.id, userId: recruiter.id, role: 'RECRUITER' } });

    const active = await repo.findManyByCompanyId({ companyId: company.id, status: 'ACTIVE' }, prisma);
    expect(active).toHaveLength(2);

    const recruitersOnly = await repo.findManyByCompanyId(
      { companyId: company.id, status: 'ACTIVE', role: 'RECRUITER' },
      prisma,
    );
    expect(recruitersOnly).toHaveLength(1);
    expect(recruitersOnly[0]!.userId).toBe(recruiter.id);
  });

  it('includes the joined user fields', async () => {
    const owner = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);

    const [member] = await repo.findManyByCompanyId({ companyId: company.id, status: 'ACTIVE' }, prisma);
    expect(member!.user.email).toBe(owner.email);
  });
});

describe('demoteCurrentOwner + promoteToOwner (the transfer-ownership primitives)', () => {
  it('demotes the current owner and promotes the target in one transaction', async () => {
    const owner = await seedUser();
    const target = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    const targetMember = await prisma.companyMember.create({
      data: { companyId: company.id, userId: target.id, role: 'ADMIN' },
    });

    await prisma.$transaction(async (tx) => {
      const demoted = await repo.demoteCurrentOwner(company.id, tx);
      expect(demoted.count).toBe(1);
      await repo.promoteToOwner(targetMember.id, tx);
    });

    const members = await repo.findManyByCompanyId({ companyId: company.id, status: 'ACTIVE' }, prisma);
    const owners = members.filter((m) => m.role === 'OWNER');
    expect(owners).toHaveLength(1);
    expect(owners[0]!.userId).toBe(target.id);
  });

  it('AC-2/AC-3 (implementer note): two simultaneous transfer attempts never leave two OWNER rows', async () => {
    const owner = await seedUser();
    const targetA = await seedUser();
    const targetB = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    const memberA = await prisma.companyMember.create({ data: { companyId: company.id, userId: targetA.id, role: 'ADMIN' } });
    const memberB = await prisma.companyMember.create({ data: { companyId: company.id, userId: targetB.id, role: 'ADMIN' } });

    const transfer = (targetMemberId: string) =>
      prisma.$transaction(async (tx) => {
        const demoted = await repo.demoteCurrentOwner(company.id, tx);
        if (demoted.count === 0) return null; // mirrors company-member.service.ts's CONCURRENT_MODIFICATION path
        return repo.promoteToOwner(targetMemberId, tx);
      });

    // Two concurrent transfer attempts. Whether Postgres's row-lock queue makes
    // both individually "succeed" (last commit demotes whoever the first one
    // just promoted — a valid outcome; see the deterministic test below for the
    // count===0 case specifically) is not the property under test here. The
    // property that must always hold, regardless of interleaving, is this:
    await Promise.all([transfer(memberA.id), transfer(memberB.id)]);

    const members = await repo.findManyByCompanyId({ companyId: company.id, status: 'ACTIVE' }, prisma);
    const owners = members.filter((m) => m.role === 'OWNER');
    expect(owners).toHaveLength(1);
  });

  it('deterministic race: a transfer blocked on the owner row lock sees the row already demoted once unblocked (count === 0)', async () => {
    const owner = await seedUser();
    const targetA = await seedUser();
    const targetB = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    const memberA = await prisma.companyMember.create({ data: { companyId: company.id, userId: targetA.id, role: 'ADMIN' } });
    const memberB = await prisma.companyMember.create({ data: { companyId: company.id, userId: targetB.id, role: 'ADMIN' } });

    let releaseA!: () => void;
    const aCanCommit = new Promise<void>((resolve) => {
      releaseA = resolve;
    });
    let signalALocked!: () => void;
    const aLocked = new Promise<void>((resolve) => {
      signalALocked = resolve;
    });

    const txA = prisma.$transaction(async (tx) => {
      const demoted = await repo.demoteCurrentOwner(company.id, tx);
      signalALocked(); // A now holds the row lock; B will block on the same UPDATE
      await aCanCommit; // hold the transaction open until B has issued its UPDATE
      await repo.promoteToOwner(memberA.id, tx);
      return demoted.count;
    });

    await aLocked;
    const txB = prisma.$transaction(async (tx) => {
      const demoted = await repo.demoteCurrentOwner(company.id, tx); // blocks until A commits
      if (demoted.count > 0) await repo.promoteToOwner(memberB.id, tx);
      return demoted.count;
    });

    await new Promise((resolve) => setTimeout(resolve, 200)); // let B's UPDATE actually start blocking
    releaseA();

    const [countA, countB] = await Promise.all([txA, txB]);
    expect(countA).toBe(1);
    expect(countB).toBe(0); // re-evaluated the WHERE clause against A's committed state — no match

    const members = await repo.findManyByCompanyId({ companyId: company.id, status: 'ACTIVE' }, prisma);
    const owners = members.filter((m) => m.role === 'OWNER');
    expect(owners).toHaveLength(1);
    expect(owners[0]!.userId).toBe(targetA.id);
  });

  it('a raw second OWNER insert (bypassing the conditional-update pattern entirely) is rejected by the index', async () => {
    const owner = await seedUser();
    const other = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);

    await expect(
      prisma.companyMember.create({ data: { companyId: company.id, userId: other.id, role: 'OWNER' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('upsertActiveMembership (invite-accept / rejoin-after-removal)', () => {
  it('creates a new row when none exists', async () => {
    const owner = await seedUser();
    const invitee = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);

    const member = await repo.upsertActiveMembership({ companyId: company.id, userId: invitee.id, role: 'RECRUITER' }, prisma);
    expect(member.status).toBe('ACTIVE');
    expect(member.user.id).toBe(invitee.id);
  });

  it('reactivates the same row (same id) for a previously removed member, rather than inserting a new one', async () => {
    const owner = await seedUser();
    const rejoining = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    const original = await prisma.companyMember.create({
      data: { companyId: company.id, userId: rejoining.id, role: 'VIEWER', status: 'REMOVED', removedAt: new Date() },
    });

    const reactivated = await repo.upsertActiveMembership(
      { companyId: company.id, userId: rejoining.id, role: 'RECRUITER' },
      prisma,
    );

    expect(reactivated.id).toBe(original.id);
    expect(reactivated.status).toBe('ACTIVE');
    expect(reactivated.role).toBe('RECRUITER');
    expect(reactivated.removedAt).toBeNull();
  });
});

describe('softRemove', () => {
  it('sets status REMOVED and removedAt, retaining the row', async () => {
    const owner = await seedUser();
    const member = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    const row = await prisma.companyMember.create({ data: { companyId: company.id, userId: member.id, role: 'VIEWER' } });

    const removed = await repo.softRemove(row.id, prisma);
    expect(removed.status).toBe('REMOVED');
    expect(removed.removedAt).not.toBeNull();
    expect(await prisma.companyMember.findUnique({ where: { id: row.id } })).not.toBeNull();
  });
});
