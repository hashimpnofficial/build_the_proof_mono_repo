import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import * as companyRepo from '@/modules/company/company.repository.js';
import * as repo from '@/modules/company/company-office.repository.js';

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
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "company_offices", "companies" RESTART IDENTITY CASCADE;');
});

let companySeq = 0;
async function seedCompany() {
  companySeq += 1;
  return companyRepo.create(
    { legalName: `Test Co ${companySeq}`, displayName: `Test Co ${companySeq}`, slug: `test-co-${companySeq}` },
    prisma,
  );
}

const BASE_OFFICE = { label: 'Bengaluru HQ', addressLine1: '42 Indiranagar 100ft Road', city: 'Bengaluru', country: 'IN' };

describe('create', () => {
  it('creates an office scoped to the company', async () => {
    const company = await seedCompany();
    const office = await repo.create({ companyId: company.id, ...BASE_OFFICE }, prisma);
    expect(office.companyId).toBe(company.id);
    expect(office.isPrimary).toBe(false);
  });

  it('AC-1: a second isPrimary insert while one already exists is rejected by the partial unique index', async () => {
    const company = await seedCompany();
    await repo.create({ companyId: company.id, ...BASE_OFFICE, isPrimary: true }, prisma);

    await expect(
      repo.create({ companyId: company.id, ...BASE_OFFICE, label: 'Second HQ', isPrimary: true }, prisma),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('two different companies may each have their own primary office — the index is scoped per company', async () => {
    const companyA = await seedCompany();
    const companyB = await seedCompany();

    await expect(
      repo.create({ companyId: companyA.id, ...BASE_OFFICE, isPrimary: true }, prisma),
    ).resolves.toMatchObject({ isPrimary: true });
    await expect(
      repo.create({ companyId: companyB.id, ...BASE_OFFICE, isPrimary: true }, prisma),
    ).resolves.toMatchObject({ isPrimary: true });
  });
});

describe('demotePrimary + create in one transaction (the actual create-time demotion path)', () => {
  it('demoting the old primary then inserting the new one succeeds cleanly', async () => {
    const company = await seedCompany();
    const first = await repo.create({ companyId: company.id, ...BASE_OFFICE, isPrimary: true }, prisma);

    await prisma.$transaction(async (tx) => {
      await repo.demotePrimary(company.id, tx);
      await repo.create({ companyId: company.id, ...BASE_OFFICE, label: 'Second HQ', isPrimary: true }, tx);
    });

    const offices = await repo.findManyByCompanyId(company.id, prisma);
    const primaries = offices.filter((o) => o.isPrimary);
    expect(primaries).toHaveLength(1);
    expect(primaries[0]!.id).not.toBe(first.id);
  });

  it('AC-1 (implementer note): two simultaneous "set as primary" requests never leave two primaries, whichever wins', async () => {
    const company = await seedCompany();
    await repo.create({ companyId: company.id, ...BASE_OFFICE, isPrimary: true }, prisma);

    const setPrimary = (label: string) =>
      prisma.$transaction(async (tx) => {
        await repo.demotePrimary(company.id, tx);
        return repo.create({ companyId: company.id, ...BASE_OFFICE, label, isPrimary: true }, tx);
      });

    // Two genuinely concurrent transactions racing to become primary.
    await Promise.all([setPrimary('Contender A'), setPrimary('Contender B')]);

    const offices = await repo.findManyByCompanyId(company.id, prisma);
    const primaries = offices.filter((o) => o.isPrimary);
    expect(primaries).toHaveLength(1);
    expect(offices).toHaveLength(3); // original + both contenders, only one still primary
  });
});

describe('countByCompanyId', () => {
  it('counts offices for the given company only', async () => {
    const companyA = await seedCompany();
    const companyB = await seedCompany();
    await repo.create({ companyId: companyA.id, ...BASE_OFFICE }, prisma);
    await repo.create({ companyId: companyA.id, ...BASE_OFFICE, label: 'Second' }, prisma);
    await repo.create({ companyId: companyB.id, ...BASE_OFFICE }, prisma);

    await expect(repo.countByCompanyId(companyA.id, prisma)).resolves.toBe(2);
    await expect(repo.countByCompanyId(companyB.id, prisma)).resolves.toBe(1);
  });
});

describe('findManyByCompanyId', () => {
  it('orders the primary office first', async () => {
    const company = await seedCompany();
    await repo.create({ companyId: company.id, ...BASE_OFFICE, label: 'Branch' }, prisma);
    await repo.create({ companyId: company.id, ...BASE_OFFICE, label: 'HQ', isPrimary: true }, prisma);

    const offices = await repo.findManyByCompanyId(company.id, prisma);
    expect(offices[0]!.label).toBe('HQ');
  });
});

describe('update', () => {
  it('updates fields', async () => {
    const company = await seedCompany();
    const office = await repo.create({ companyId: company.id, ...BASE_OFFICE }, prisma);

    const updated = await repo.update(office.id, { city: 'Mumbai' }, prisma);
    expect(updated.city).toBe('Mumbai');
  });
});

describe('remove', () => {
  it('deletes the office', async () => {
    const company = await seedCompany();
    const office = await repo.create({ companyId: company.id, ...BASE_OFFICE }, prisma);

    await repo.remove(office.id, prisma);
    expect(await repo.findById(office.id, prisma)).toBeNull();
  });

  it('cascades when the company is deleted', async () => {
    const company = await seedCompany();
    await repo.create({ companyId: company.id, ...BASE_OFFICE }, prisma);

    await companyRepo.remove(company.id, prisma);
    expect(await repo.findManyByCompanyId(company.id, prisma)).toEqual([]);
  });
});
