import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import * as companyRepo from '@/modules/company/company.repository.js';
import * as repo from '@/modules/company/company-invite.repository.js';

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
    'TRUNCATE TABLE "company_invites", "company_members", "companies", "users" RESTART IDENTITY CASCADE;',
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

const FUTURE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

describe('create', () => {
  it('creates a PENDING invite with the joined inviter', async () => {
    const owner = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);

    const invite = await repo.create(
      { companyId: company.id, email: 'arjun@example.com', role: 'RECRUITER', tokenHash: 'hash1', invitedById: owner.id, expiresAt: FUTURE },
      prisma,
    );

    expect(invite.status).toBe('PENDING');
    expect(invite.invitedBy.id).toBe(owner.id);
  });

  it('AC-9: a second PENDING invite for the same (company, email) is rejected by the partial index', async () => {
    const owner = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    await repo.create(
      { companyId: company.id, email: 'sana@example.com', role: 'RECRUITER', tokenHash: 'hash1', invitedById: owner.id, expiresAt: FUTURE },
      prisma,
    );

    await expect(
      repo.create(
        { companyId: company.id, email: 'sana@example.com', role: 'ADMIN', tokenHash: 'hash2', invitedById: owner.id, expiresAt: FUTURE },
        prisma,
      ),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('the partial index is case-insensitive on email', async () => {
    const owner = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    await repo.create(
      { companyId: company.id, email: 'sana@example.com', role: 'RECRUITER', tokenHash: 'hash1', invitedById: owner.id, expiresAt: FUTURE },
      prisma,
    );

    await expect(
      repo.create(
        { companyId: company.id, email: 'SANA@EXAMPLE.COM', role: 'ADMIN', tokenHash: 'hash2', invitedById: owner.id, expiresAt: FUTURE },
        prisma,
      ),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('a second invite for the same email is allowed once the first is no longer PENDING', async () => {
    const owner = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    const first = await repo.create(
      { companyId: company.id, email: 'sana@example.com', role: 'RECRUITER', tokenHash: 'hash1', invitedById: owner.id, expiresAt: FUTURE },
      prisma,
    );
    await repo.markRevoked(first.id, prisma);

    await expect(
      repo.create(
        { companyId: company.id, email: 'sana@example.com', role: 'ADMIN', tokenHash: 'hash2', invitedById: owner.id, expiresAt: FUTURE },
        prisma,
      ),
    ).resolves.toMatchObject({ status: 'PENDING' });
  });

  it('the same email may have a pending invite in two different companies', async () => {
    const ownerA = await seedUser();
    const ownerB = await seedUser();
    const companyA = await seedCompanyWithOwner(ownerA.id);
    const companyB = await seedCompanyWithOwner(ownerB.id);

    await expect(
      repo.create(
        { companyId: companyA.id, email: 'shared@example.com', role: 'RECRUITER', tokenHash: 'hash1', invitedById: ownerA.id, expiresAt: FUTURE },
        prisma,
      ),
    ).resolves.toBeTruthy();
    await expect(
      repo.create(
        { companyId: companyB.id, email: 'shared@example.com', role: 'ADMIN', tokenHash: 'hash2', invitedById: ownerB.id, expiresAt: FUTURE },
        prisma,
      ),
    ).resolves.toBeTruthy();
  });
});

describe('markAccepted (single-use consumption)', () => {
  it('succeeds exactly once — a second call on the same id affects zero rows', async () => {
    const owner = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    const invite = await repo.create(
      { companyId: company.id, email: 'arjun@example.com', role: 'RECRUITER', tokenHash: 'hash1', invitedById: owner.id, expiresAt: FUTURE },
      prisma,
    );

    const first = await repo.markAccepted(invite.id, prisma);
    expect(first.count).toBe(1);

    const second = await repo.markAccepted(invite.id, prisma);
    expect(second.count).toBe(0);

    const reloaded = await repo.findById(invite.id, prisma);
    expect(reloaded?.status).toBe('ACCEPTED');
  });

  it('two simultaneous accepts of the identical token: exactly one consumes it', async () => {
    const owner = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    const invite = await repo.create(
      { companyId: company.id, email: 'arjun@example.com', role: 'RECRUITER', tokenHash: 'hash1', invitedById: owner.id, expiresAt: FUTURE },
      prisma,
    );

    const [a, b] = await Promise.all([repo.markAccepted(invite.id, prisma), repo.markAccepted(invite.id, prisma)]);
    const counts = [a.count, b.count].sort();
    expect(counts).toEqual([0, 1]);
  });
});

describe('markRevoked', () => {
  it('is a no-op once already ACCEPTED', async () => {
    const owner = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    const invite = await repo.create(
      { companyId: company.id, email: 'arjun@example.com', role: 'RECRUITER', tokenHash: 'hash1', invitedById: owner.id, expiresAt: FUTURE },
      prisma,
    );
    await repo.markAccepted(invite.id, prisma);

    const result = await repo.markRevoked(invite.id, prisma);
    expect(result.count).toBe(0);
    expect((await repo.findById(invite.id, prisma))?.status).toBe('ACCEPTED');
  });
});

describe('findManyByCompanyId', () => {
  it('returns every invite for the company, newest first', async () => {
    const owner = await seedUser();
    const company = await seedCompanyWithOwner(owner.id);
    await repo.create(
      { companyId: company.id, email: 'a@example.com', role: 'RECRUITER', tokenHash: 'hash1', invitedById: owner.id, expiresAt: FUTURE },
      prisma,
    );
    await repo.create(
      { companyId: company.id, email: 'b@example.com', role: 'ADMIN', tokenHash: 'hash2', invitedById: owner.id, expiresAt: FUTURE },
      prisma,
    );

    const invites = await repo.findManyByCompanyId(company.id, prisma);
    expect(invites).toHaveLength(2);
    expect(invites[0]!.email).toBe('b@example.com');
  });
});
