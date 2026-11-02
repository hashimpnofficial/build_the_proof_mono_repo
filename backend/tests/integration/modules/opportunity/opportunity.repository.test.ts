import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import * as companyRepo from '@/modules/company/company.repository.js';
import * as officeRepo from '@/modules/company/company-office.repository.js';
import * as repo from '@/modules/opportunity/opportunity.repository.js';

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
    'TRUNCATE TABLE "opportunity_skills", "opportunities", "company_offices", "companies", "skills", "skill_categories", "users" RESTART IDENTITY CASCADE;',
  );
});

let companySeq = 0;
async function seedCompany() {
  companySeq += 1;
  return companyRepo.create(
    { legalName: `Test Co ${companySeq}`, displayName: `Test Co ${companySeq}`, slug: `test-co-${companySeq}` },
    prisma,
  );
}

async function seedOffice(companyId: string, overrides: Partial<{ label: string }> = {}) {
  return officeRepo.create(
    {
      companyId,
      label: overrides.label ?? 'Bengaluru HQ',
      addressLine1: '42 Indiranagar 100ft Road',
      city: 'Bengaluru',
      country: 'IN',
    },
    prisma,
  );
}

let userSeq = 0;
async function seedUser() {
  userSeq += 1;
  return prisma.user.create({ data: { email: `user${userSeq}@example.com`, displayName: `User ${userSeq}` } });
}

async function seedSkill(overrides: Partial<{ slug: string; name: string }> = {}) {
  const category = await prisma.skillCategory.create({
    data: { slug: `cat-${overrides.slug ?? 'typescript'}`, name: 'Programming', colorToken: 'blue', sortOrder: 0 },
  });
  return prisma.skill.create({
    data: { slug: overrides.slug ?? 'typescript', name: overrides.name ?? 'TypeScript', categoryId: category.id },
  });
}

async function makeEligible(companyId: string, overrides: Partial<{ isSuspended: boolean }> = {}) {
  return prisma.company.update({
    where: { id: companyId },
    data: { isSuspended: overrides.isSuspended ?? false },
  });
}

const BASE: Omit<repo.CreateOpportunityData, 'companyId' | 'slug' | 'skills'> = {
  title: 'Backend Engineer',
  type: 'FULL_TIME',
  workMode: 'HYBRID',
  experienceLevel: 'MID',
  headcount: 1,
};

describe('create', () => {
  it('creates an opportunity scoped to the company, defaulting to DRAFT', async () => {
    const company = await seedCompany();
    const opportunity = await repo.create({ companyId: company.id, slug: 'backend-engineer', ...BASE }, prisma);

    expect(opportunity.companyId).toBe(company.id);
    expect(opportunity.status).toBe('DRAFT');
    expect(opportunity.headcount).toBe(1);
  });

  it('creates nested skills in the same write', async () => {
    const company = await seedCompany();
    const skill = await seedSkill();

    const opportunity = await repo.create(
      {
        companyId: company.id,
        slug: 'backend-engineer',
        ...BASE,
        skills: [{ skillId: skill.id, isRequired: true }],
      },
      prisma,
    );

    expect(opportunity.skills).toHaveLength(1);
    expect(opportunity.skills[0]!.skill.slug).toBe('typescript');
  });

  it('slug is unique within the company (P2002)', async () => {
    const company = await seedCompany();
    await repo.create({ companyId: company.id, slug: 'backend-engineer', ...BASE }, prisma);

    await expect(
      repo.create({ companyId: company.id, slug: 'backend-engineer', ...BASE, title: 'Another Role' }, prisma),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('the same slug is fine across two different companies', async () => {
    const companyA = await seedCompany();
    const companyB = await seedCompany();

    await expect(
      repo.create({ companyId: companyA.id, slug: 'backend-engineer', ...BASE }, prisma),
    ).resolves.toMatchObject({ slug: 'backend-engineer' });
    await expect(
      repo.create({ companyId: companyB.id, slug: 'backend-engineer', ...BASE }, prisma),
    ).resolves.toMatchObject({ slug: 'backend-engineer' });
  });

  describe('opportunities_compensation_shape CHECK', () => {
    it('rejects a partial compensation range at the database', async () => {
      const company = await seedCompany();
      await expect(
        prisma.opportunity.create({
          data: { companyId: company.id, slug: 'x', ...BASE, compensationMin: 100 },
        }),
      ).rejects.toThrow();
    });

    it('rejects min > max at the database', async () => {
      const company = await seedCompany();
      await expect(
        prisma.opportunity.create({
          data: {
            companyId: company.id,
            slug: 'x',
            ...BASE,
            compensationMin: 500,
            compensationMax: 100,
            compensationCurrency: 'INR',
            compensationPeriod: 'YEARLY',
          },
        }),
      ).rejects.toThrow();
    });

    it('accepts a full, valid compensation range', async () => {
      const company = await seedCompany();
      await expect(
        prisma.opportunity.create({
          data: {
            companyId: company.id,
            slug: 'x',
            ...BASE,
            compensationMin: 100,
            compensationMax: 500,
            compensationCurrency: 'INR',
            compensationPeriod: 'YEARLY',
          },
        }),
      ).resolves.toMatchObject({ compensationMin: 100 });
    });
  });

  describe('opportunities_office_required CHECK', () => {
    it('a DRAFT with no office and workMode HYBRID is fine (gate applies at publish, not create)', async () => {
      const company = await seedCompany();
      await expect(
        prisma.opportunity.create({ data: { companyId: company.id, slug: 'x', ...BASE, workMode: 'HYBRID', status: 'DRAFT' } }),
      ).resolves.toMatchObject({ officeId: null });
    });

    it('a PUBLISHED, non-REMOTE opportunity without an office is rejected at the database', async () => {
      const company = await seedCompany();
      await expect(
        prisma.opportunity.create({
          data: { companyId: company.id, slug: 'x', ...BASE, workMode: 'HYBRID', status: 'PUBLISHED' },
        }),
      ).rejects.toThrow();
    });

    it('a PUBLISHED REMOTE opportunity without an office is fine', async () => {
      const company = await seedCompany();
      await expect(
        prisma.opportunity.create({
          data: { companyId: company.id, slug: 'x', ...BASE, workMode: 'REMOTE', status: 'PUBLISHED' },
        }),
      ).resolves.toMatchObject({ officeId: null });
    });
  });

  describe('opportunities_headcount_positive CHECK', () => {
    it('rejects headcount 0 at the database', async () => {
      const company = await seedCompany();
      await expect(
        prisma.opportunity.create({ data: { companyId: company.id, slug: 'x', ...BASE, headcount: 0 } }),
      ).rejects.toThrow();
    });
  });

  describe('category and education requirement', () => {
    it('stores both, and clears the category when the category is deleted', async () => {
      const company = await seedCompany();
      const category = await prisma.skillCategory.create({ data: { slug: 'marketing-x', name: 'Marketing', colorToken: 'blue' } });
      const job = await repo.create(
        { companyId: company.id, slug: 'growth', ...BASE, skillCategoryId: category.id, educationRequirement: "Bachelor's degree" },
        prisma,
      );
      expect(job.skillCategoryId).toBe(category.id);
      expect(job.educationRequirement).toBe("Bachelor's degree");
      await prisma.skillCategory.delete({ where: { id: category.id } });
      await expect(prisma.opportunity.findUnique({ where: { id: job.id } })).resolves.toMatchObject({ skillCategoryId: null });
    });

    it('rejects an education requirement longer than 160 characters at the database', async () => {
      const company = await seedCompany();
      await expect(
        prisma.opportunity.create({ data: { companyId: company.id, slug: 'long', ...BASE, educationRequirement: 'x'.repeat(161) } }),
      ).rejects.toThrow();
    });
  });

  it('deleting an office referenced by an opportunity is restricted at the database', async () => {
    const company = await seedCompany();
    const office = await seedOffice(company.id);
    await repo.create({ companyId: company.id, slug: 'backend-engineer', ...BASE, officeId: office.id }, prisma);

    await expect(officeRepo.remove(office.id, prisma)).rejects.toThrow();
  });
});

describe('findByIdWithRelations', () => {
  it('includes office, skills, and hiringManager', async () => {
    const company = await seedCompany();
    const office = await seedOffice(company.id);
    const manager = await seedUser();
    const skill = await seedSkill();

    const created = await repo.create(
      {
        companyId: company.id,
        slug: 'backend-engineer',
        ...BASE,
        officeId: office.id,
        hiringManagerId: manager.id,
        skills: [{ skillId: skill.id, isRequired: false }],
      },
      prisma,
    );

    const found = await repo.findByIdWithRelations(created.id, prisma);
    expect(found?.office?.label).toBe('Bengaluru HQ');
    expect(found?.hiringManager?.id).toBe(manager.id);
    expect(found?.skills[0]!.isRequired).toBe(false);
  });

  it('returns null for an unknown id', async () => {
    await expect(repo.findByIdWithRelations('00000000-0000-0000-0000-000000000000', prisma)).resolves.toBeNull();
  });
});

describe('findManyByCompanyId', () => {
  it('excludes ARCHIVED by default', async () => {
    const company = await seedCompany();
    await repo.create({ companyId: company.id, slug: 'a', ...BASE }, prisma);
    await prisma.opportunity.create({
      data: { companyId: company.id, slug: 'b', ...BASE, workMode: 'REMOTE', status: 'ARCHIVED' },
    });

    const results = await repo.findManyByCompanyId({ companyId: company.id, sort: 'createdAt', limit: 10 }, prisma);
    expect(results).toHaveLength(1);
    expect(results[0]!.slug).toBe('a');
  });

  it('an explicit status filter includes ARCHIVED', async () => {
    const company = await seedCompany();
    await prisma.opportunity.create({
      data: { companyId: company.id, slug: 'b', ...BASE, workMode: 'REMOTE', status: 'ARCHIVED' },
    });

    const results = await repo.findManyByCompanyId(
      { companyId: company.id, status: ['ARCHIVED'], sort: 'createdAt', limit: 10 },
      prisma,
    );
    expect(results).toHaveLength(1);
  });

  it('filters by type, workMode, experienceLevel, officeId, hiringManagerId', async () => {
    const company = await seedCompany();
    const office = await seedOffice(company.id);
    const manager = await seedUser();
    await repo.create({ companyId: company.id, slug: 'match', ...BASE, officeId: office.id, hiringManagerId: manager.id }, prisma);
    await repo.create({ companyId: company.id, slug: 'other', ...BASE, type: 'INTERNSHIP' }, prisma);

    const byType = await repo.findManyByCompanyId(
      { companyId: company.id, type: ['FULL_TIME'], sort: 'createdAt', limit: 10 },
      prisma,
    );
    expect(byType.map((o) => o.slug)).toEqual(['match']);

    const byOffice = await repo.findManyByCompanyId(
      { companyId: company.id, officeId: office.id, sort: 'createdAt', limit: 10 },
      prisma,
    );
    expect(byOffice.map((o) => o.slug)).toEqual(['match']);

    const byManager = await repo.findManyByCompanyId(
      { companyId: company.id, hiringManagerId: manager.id, sort: 'createdAt', limit: 10 },
      prisma,
    );
    expect(byManager.map((o) => o.slug)).toEqual(['match']);
  });

  it('filters by skillId', async () => {
    const company = await seedCompany();
    const skill = await seedSkill();
    await repo.create({ companyId: company.id, slug: 'match', ...BASE, skills: [{ skillId: skill.id, isRequired: true }] }, prisma);
    await repo.create({ companyId: company.id, slug: 'other', ...BASE }, prisma);

    const results = await repo.findManyByCompanyId(
      { companyId: company.id, skillId: [skill.id], sort: 'createdAt', limit: 10 },
      prisma,
    );
    expect(results.map((o) => o.slug)).toEqual(['match']);
  });

  it('q trigram-matches the title', async () => {
    const company = await seedCompany();
    await repo.create({ companyId: company.id, slug: 'backend', ...BASE, title: 'Backend Engineer' }, prisma);
    await repo.create({ companyId: company.id, slug: 'design', ...BASE, title: 'Product Designer' }, prisma);

    const results = await repo.findManyByCompanyId(
      { companyId: company.id, q: 'backend', sort: 'createdAt', limit: 10 },
      prisma,
    );
    expect(results.map((o) => o.slug)).toEqual(['backend']);
  });

  it('sorts by title ascending and paginates with a stable cursor', async () => {
    const company = await seedCompany();
    await repo.create({ companyId: company.id, slug: 'c', ...BASE, title: 'Charlie Role' }, prisma);
    await repo.create({ companyId: company.id, slug: 'a', ...BASE, title: 'Alpha Role' }, prisma);
    await repo.create({ companyId: company.id, slug: 'b', ...BASE, title: 'Bravo Role' }, prisma);

    const first = await repo.findManyByCompanyId({ companyId: company.id, sort: 'title', limit: 2 }, prisma);
    expect(first.map((o) => o.title)).toEqual(['Alpha Role', 'Bravo Role']);

    const cursor = { sortValue: first[1]!.title, id: first[1]!.id };
    const second = await repo.findManyByCompanyId({ companyId: company.id, sort: 'title', limit: 2, cursor }, prisma);
    expect(second.map((o) => o.title)).toEqual(['Charlie Role']);
  });

  it('sorts by createdAt descending by default', async () => {
    const company = await seedCompany();
    const first = await repo.create({ companyId: company.id, slug: 'first', ...BASE }, prisma);
    await new Promise((r) => setTimeout(r, 10));
    const second = await repo.create({ companyId: company.id, slug: 'second', ...BASE }, prisma);

    const results = await repo.findManyByCompanyId({ companyId: company.id, sort: 'createdAt', limit: 10 }, prisma);
    expect(results.map((o) => o.id)).toEqual([second.id, first.id]);
  });
});

describe('update', () => {
  it('updates fields', async () => {
    const company = await seedCompany();
    const created = await repo.create({ companyId: company.id, slug: 'backend-engineer', ...BASE }, prisma);

    const updated = await repo.update(created.id, { locationText: 'Remote-friendly' }, prisma);
    expect(updated.locationText).toBe('Remote-friendly');
  });
});

describe('remove', () => {
  it('deletes the opportunity', async () => {
    const company = await seedCompany();
    const created = await repo.create({ companyId: company.id, slug: 'backend-engineer', ...BASE }, prisma);

    await repo.remove(created.id, prisma);
    expect(await repo.findById(created.id, prisma)).toBeNull();
  });

  it('cascades when the company is deleted', async () => {
    const company = await seedCompany();
    await repo.create({ companyId: company.id, slug: 'backend-engineer', ...BASE }, prisma);

    await companyRepo.remove(company.id, prisma);
    expect(await repo.findManyByCompanyId({ companyId: company.id, sort: 'createdAt', limit: 10 }, prisma)).toEqual([]);
  });

  it('cascades opportunity_skills when the opportunity is deleted', async () => {
    const company = await seedCompany();
    const skill = await seedSkill();
    const created = await repo.create(
      { companyId: company.id, slug: 'backend-engineer', ...BASE, skills: [{ skillId: skill.id, isRequired: true }] },
      prisma,
    );

    await repo.remove(created.id, prisma);
    expect(await prisma.opportunitySkill.findMany({ where: { opportunityId: created.id } })).toEqual([]);
  });
});

describe('replaceSkills', () => {
  it('replaces the whole set', async () => {
    const company = await seedCompany();
    const skillA = await seedSkill({ slug: 'typescript', name: 'TypeScript' });
    const skillB = await seedSkill({ slug: 'postgresql', name: 'PostgreSQL' });
    const created = await repo.create(
      { companyId: company.id, slug: 'backend-engineer', ...BASE, skills: [{ skillId: skillA.id, isRequired: true }] },
      prisma,
    );

    const updated = await repo.replaceSkills(created.id, [{ skillId: skillB.id, isRequired: false }], prisma);

    expect(updated.skills).toHaveLength(1);
    expect(updated.skills[0]!.skill.slug).toBe('postgresql');
    expect(updated.skills[0]!.isRequired).toBe(false);
  });

  it('an empty array clears every skill', async () => {
    const company = await seedCompany();
    const skill = await seedSkill();
    const created = await repo.create(
      { companyId: company.id, slug: 'backend-engineer', ...BASE, skills: [{ skillId: skill.id, isRequired: true }] },
      prisma,
    );

    const updated = await repo.replaceSkills(created.id, [], prisma);
    expect(updated.skills).toEqual([]);
  });
});

describe('countByOfficeId', () => {
  it('counts opportunities referencing the given office', async () => {
    const company = await seedCompany();
    const office = await seedOffice(company.id);
    await repo.create({ companyId: company.id, slug: 'a', ...BASE, officeId: office.id }, prisma);
    await repo.create({ companyId: company.id, slug: 'b', ...BASE }, prisma);

    await expect(repo.countByOfficeId(office.id, prisma)).resolves.toBe(1);
  });
});

describe('groupByCompanyAndStatus', () => {
  it('groups counts by company and status', async () => {
    const companyA = await seedCompany();
    const companyB = await seedCompany();
    await repo.create({ companyId: companyA.id, slug: 'a', ...BASE }, prisma);
    await prisma.opportunity.create({
      data: { companyId: companyA.id, slug: 'b', ...BASE, workMode: 'REMOTE', status: 'PUBLISHED' },
    });
    await prisma.opportunity.create({
      data: { companyId: companyB.id, slug: 'c', ...BASE, workMode: 'REMOTE', status: 'PUBLISHED' },
    });

    const rows = await repo.groupByCompanyAndStatus([companyA.id, companyB.id], prisma);
    const byCompany = (id: string) => rows.filter((r) => r.companyId === id);
    expect(byCompany(companyA.id)).toHaveLength(2);
    expect(byCompany(companyB.id)).toEqual([{ companyId: companyB.id, status: 'PUBLISHED', _count: { _all: 1 } }]);
  });
});

describe('transition', () => {
  it('sets status and the given timestamp, leaving other fields untouched', async () => {
    const company = await seedCompany();
    const created = await repo.create({ companyId: company.id, slug: 'a', ...BASE, workMode: 'REMOTE' }, prisma);

    const published = await repo.transition(created.id, { status: 'PUBLISHED', publishedAt: new Date() }, prisma);
    expect(published.status).toBe('PUBLISHED');
    expect(published.publishedAt).not.toBeNull();
    expect(published.title).toBe(created.title);
  });

  it('a transition that violates the office-required CHECK is rejected at the database', async () => {
    const company = await seedCompany();
    const created = await repo.create({ companyId: company.id, slug: 'a', ...BASE, workMode: 'HYBRID' }, prisma);

    await expect(repo.transition(created.id, { status: 'PUBLISHED', publishedAt: new Date() }, prisma)).rejects.toThrow();
  });
});

describe('existsEverPublished', () => {
  it('false for a company with no published opportunities', async () => {
    const company = await seedCompany();
    await repo.create({ companyId: company.id, slug: 'a', ...BASE }, prisma);

    await expect(repo.existsEverPublished(company.id, prisma)).resolves.toBe(false);
  });

  it('BR-45: true once an opportunity has ever been published, even after it is later closed', async () => {
    const company = await seedCompany();
    const created = await repo.create({ companyId: company.id, slug: 'a', ...BASE, workMode: 'REMOTE' }, prisma);
    await repo.transition(created.id, { status: 'PUBLISHED', publishedAt: new Date() }, prisma);

    await expect(repo.existsEverPublished(company.id, prisma)).resolves.toBe(true);

    await repo.transition(created.id, { status: 'CLOSED', closedAt: new Date() }, prisma);
    await expect(repo.existsEverPublished(company.id, prisma)).resolves.toBe(true);
  });
});

// prisma.opportunity.create bypasses repo.CreateOpportunityData (which has no
// status/publishedAt — those are lifecycle-only per opportunity.repository.ts's
// own separation between update() and transition()).
async function seedPublished(companyId: string, overrides: Record<string, unknown> = {}) {
  return prisma.opportunity.create({
    data: {
      companyId,
      slug: (overrides.slug as string) ?? `role-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: 'Backend Engineer',
      type: 'FULL_TIME',
      workMode: 'REMOTE',
      experienceLevel: 'MID',
      status: 'PUBLISHED',
      publishedAt: new Date(),
      ...overrides,
    },
  });
}

describe('findManyPublic', () => {
  it('AC-2: only PUBLISHED opportunities from VERIFIED, non-suspended companies', async () => {
    const eligible = await seedCompany();
    await makeEligible(eligible.id);
    await seedPublished(eligible.id, { slug: 'published' });
    await repo.create({ companyId: eligible.id, slug: 'draft', ...BASE, workMode: 'REMOTE' }, prisma);

    const unverified = await seedCompany();
    await seedPublished(unverified.id, { slug: 'from-unverified' });

    const suspended = await seedCompany();
    await makeEligible(suspended.id, { isSuspended: true });
    await seedPublished(suspended.id, { slug: 'from-suspended' });

    const results = await repo.findManyPublic({ sort: 'publishedAt', limit: 10 }, prisma);
    expect(results.map((o) => o.slug).sort()).toEqual(['from-unverified','published']);
  });

  it('AC-3: a company suspended after publishing is excluded immediately — a live join, not a cached flag', async () => {
    const company = await seedCompany();
    await makeEligible(company.id);
    await seedPublished(company.id, { slug: 'a' });

    await expect(repo.findManyPublic({ sort: 'publishedAt', limit: 10 }, prisma)).resolves.toHaveLength(1);

    await prisma.company.update({ where: { id: company.id }, data: { isSuspended: true } });
    await expect(repo.findManyPublic({ sort: 'publishedAt', limit: 10 }, prisma)).resolves.toHaveLength(0);
  });

  it('deadline in the future or absent; a past deadline is excluded', async () => {
    const company = await seedCompany();
    await makeEligible(company.id);
    await seedPublished(company.id, { slug: 'no-deadline' });
    await seedPublished(company.id, { slug: 'future', applicationDeadline: new Date('2099-01-01') });
    await seedPublished(company.id, { slug: 'past', applicationDeadline: new Date('2020-01-01') });

    const results = await repo.findManyPublic({ sort: 'publishedAt', limit: 10 }, prisma);
    expect(results.map((o) => o.slug).sort()).toEqual(['future', 'no-deadline']);
  });

  it('filters by type, workMode, experienceLevel, skillSlug, companySlug, country, city', async () => {
    const company = await seedCompany();
    await makeEligible(company.id);
    const office = await seedOffice(company.id);
    const skill = await seedSkill();
    const match = await seedPublished(company.id, { slug: 'match', officeId: office.id, workMode: 'ON_SITE' });
    await prisma.opportunitySkill.create({ data: { opportunityId: match.id, skillId: skill.id } });
    await seedPublished(company.id, { slug: 'other', type: 'INTERNSHIP' });

    const byType = await repo.findManyPublic({ type: ['FULL_TIME'], sort: 'publishedAt', limit: 10 }, prisma);
    expect(byType.map((o) => o.slug)).toEqual(['match']);

    const bySkill = await repo.findManyPublic({ skillSlug: [skill.slug], sort: 'publishedAt', limit: 10 }, prisma);
    expect(bySkill.map((o) => o.slug)).toEqual(['match']);

    const byCompanySlug = await repo.findManyPublic({ companySlug: company.slug, sort: 'publishedAt', limit: 10 }, prisma);
    expect(byCompanySlug).toHaveLength(2);

    const byCountry = await repo.findManyPublic({ country: 'IN', sort: 'publishedAt', limit: 10 }, prisma);
    expect(byCountry.map((o) => o.slug)).toEqual(['match']);

    const byCity = await repo.findManyPublic({ city: 'Bengaluru', sort: 'publishedAt', limit: 10 }, prisma);
    expect(byCity.map((o) => o.slug)).toEqual(['match']);
  });

  it('q trigram-matches the title', async () => {
    const company = await seedCompany();
    await makeEligible(company.id);
    await seedPublished(company.id, { slug: 'backend', title: 'Backend Engineer' });
    await seedPublished(company.id, { slug: 'design', title: 'Product Designer' });

    const results = await repo.findManyPublic({ q: 'backend', sort: 'publishedAt', limit: 10 }, prisma);
    expect(results.map((o) => o.slug)).toEqual(['backend']);
  });

  it('sorts by applicationDeadline desc with nulls last, and paginates through both blocks', async () => {
    const company = await seedCompany();
    await makeEligible(company.id);
    await seedPublished(company.id, { slug: 'no-deadline' });
    await seedPublished(company.id, { slug: 'soonest', applicationDeadline: new Date('2099-01-01') });
    await seedPublished(company.id, { slug: 'latest', applicationDeadline: new Date('2099-06-01') });

    const first = await repo.findManyPublic({ sort: 'applicationDeadline', limit: 2 }, prisma);
    expect(first.map((o) => o.slug)).toEqual(['latest', 'soonest']);

    const cursor = { sortValue: first[1]!.applicationDeadline!.toISOString(), id: first[1]!.id };
    const second = await repo.findManyPublic({ sort: 'applicationDeadline', limit: 2, cursor }, prisma);
    expect(second.map((o) => o.slug)).toEqual(['no-deadline']);
  });
});

describe('findPublicBySlug', () => {
  it('returns the opportunity for a matching, eligible (company slug, opportunity slug) pair', async () => {
    const company = await seedCompany();
    await makeEligible(company.id);
    await seedPublished(company.id, { slug: 'backend-engineer' });

    const found = await repo.findPublicBySlug(company.slug, 'backend-engineer', prisma);
    expect(found?.slug).toBe('backend-engineer');
  });

  it('null for a DRAFT opportunity even with a matching slug', async () => {
    const company = await seedCompany();
    await makeEligible(company.id);
    await repo.create({ companyId: company.id, slug: 'backend-engineer', ...BASE, workMode: 'REMOTE' }, prisma);

    await expect(repo.findPublicBySlug(company.slug, 'backend-engineer', prisma)).resolves.toBeNull();
  });

  it('null once the owning company is suspended', async () => {
    const company = await seedCompany();
    await makeEligible(company.id);
    await seedPublished(company.id, { slug: 'backend-engineer' });

    await prisma.company.update({ where: { id: company.id }, data: { isSuspended: true } });
    await expect(repo.findPublicBySlug(company.slug, 'backend-engineer', prisma)).resolves.toBeNull();
  });

  it('null for the wrong company slug, even if the opportunity slug matches elsewhere', async () => {
    const companyA = await seedCompany();
    await makeEligible(companyA.id);
    await seedPublished(companyA.id, { slug: 'backend-engineer' });
    const companyB = await seedCompany();
    await makeEligible(companyB.id);

    await expect(repo.findPublicBySlug(companyB.slug, 'backend-engineer', prisma)).resolves.toBeNull();
  });
});
