import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import * as repo from '@/modules/company/company.repository.js';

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

describe('create + addOwner', () => {
  it('creates a company at UNVERIFIED with a unique slug, then adds the owner', async () => {
    const owner = await seedUser('owner@example.com');
    const company = await repo.create(
      { legalName: 'Orbit Commerce Private Limited', displayName: 'Orbit Commerce', slug: 'orbit-commerce' },
      prisma,
    );
    expect(company.verificationStatus).toBe('UNVERIFIED');

    await repo.addOwner(company.id, owner.id, prisma);

    const member = await prisma.companyMember.findUniqueOrThrow({
      where: { companyId_userId: { companyId: company.id, userId: owner.id } },
    });
    expect(member.role).toBe('OWNER');
    expect(member.status).toBe('ACTIVE');
  });

  it('AC-3: a duplicate slug is rejected with P2002, arbitrated by the database', async () => {
    await repo.create({ legalName: 'Orbit Commerce', displayName: 'Orbit Commerce', slug: 'orbit-commerce' }, prisma);

    await expect(
      repo.create({ legalName: 'Orbit Copy', displayName: 'Orbit Copy', slug: 'orbit-commerce' }, prisma),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('findByIdWithActiveMemberCount', () => {
  it('counts only ACTIVE members', async () => {
    const owner = await seedUser('owner2@example.com');
    const removed = await seedUser('removed@example.com');
    const company = await repo.create(
      { legalName: 'Orbit Commerce', displayName: 'Orbit Commerce', slug: 'orbit-commerce-2' },
      prisma,
    );
    await repo.addOwner(company.id, owner.id, prisma);
    await prisma.companyMember.create({
      data: { companyId: company.id, userId: removed.id, role: 'VIEWER', status: 'REMOVED' },
    });

    const found = await repo.findByIdWithActiveMemberCount(company.id, prisma);

    expect(found?._count.members).toBe(1);
  });

  it('returns null for an unknown id', async () => {
    const found = await repo.findByIdWithActiveMemberCount('00000000-0000-0000-0000-000000000000', prisma);
    expect(found).toBeNull();
  });
});

describe('findManyByIdWithActiveMemberCount', () => {
  it('paginates newest-first with a stable (createdAt, id) cursor', async () => {
    const a = await repo.create({ legalName: 'A Co', displayName: 'A Co', slug: 'a-co' }, prisma);
    await new Promise((r) => setTimeout(r, 5));
    const b = await repo.create({ legalName: 'B Co', displayName: 'B Co', slug: 'b-co' }, prisma);
    await new Promise((r) => setTimeout(r, 5));
    const c = await repo.create({ legalName: 'C Co', displayName: 'C Co', slug: 'c-co' }, prisma);

    const firstPage = await repo.findManyByIdWithActiveMemberCount(
      { companyIds: [a.id, b.id, c.id], limit: 2 },
      prisma,
    );
    expect(firstPage.map((x) => x.id)).toEqual([c.id, b.id]);

    const secondPage = await repo.findManyByIdWithActiveMemberCount(
      {
        companyIds: [a.id, b.id, c.id],
        cursor: { createdAt: firstPage[1]!.createdAt, id: firstPage[1]!.id },
        limit: 2,
      },
      prisma,
    );
    expect(secondPage.map((x) => x.id)).toEqual([a.id]);
  });

  it('only returns companies within the given id set', async () => {
    const a = await repo.create({ legalName: 'A Co', displayName: 'A Co', slug: 'a-co-2' }, prisma);
    await repo.create({ legalName: 'B Co', displayName: 'B Co', slug: 'b-co-2' }, prisma);

    const rows = await repo.findManyByIdWithActiveMemberCount({ companyIds: [a.id], limit: 20 }, prisma);
    expect(rows.map((x) => x.id)).toEqual([a.id]);
  });
});

describe('update', () => {
  it('updates fields including a regenerated slug', async () => {
    const company = await repo.create(
      { legalName: 'Orbit Commerce', displayName: 'Orbit Commerce', slug: 'orbit-commerce-3' },
      prisma,
    );

    const updated = await repo.update(company.id, { displayName: 'Orbit Labs', slug: 'orbit-labs' }, prisma);

    expect(updated.displayName).toBe('Orbit Labs');
    expect(updated.slug).toBe('orbit-labs');
  });
});

describe('remove', () => {
  it('cascades to company_members', async () => {
    const owner = await seedUser('owner3@example.com');
    const company = await repo.create(
      { legalName: 'Orbit Commerce', displayName: 'Orbit Commerce', slug: 'orbit-commerce-4' },
      prisma,
    );
    await repo.addOwner(company.id, owner.id, prisma);

    await repo.remove(company.id, prisma);

    expect(await prisma.company.findUnique({ where: { id: company.id } })).toBeNull();
    expect(await prisma.companyMember.findMany({ where: { companyId: company.id } })).toEqual([]);
  });
});
