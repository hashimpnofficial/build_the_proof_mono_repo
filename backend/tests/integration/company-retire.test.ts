import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';

let db: TestDatabase;
let prisma: PrismaClient;
let companyHasHistory: (id: string) => Promise<boolean>;
let retireCompany: (id: string) => Promise<void>;
let createCompanyService: typeof import('@/modules/company/company.service.js').createCompanyService;
let deleteAccount: typeof import('@/modules/auth/auth.service.js').deleteAccount;

beforeAll(async () => {
  db = await startTestDatabase();
  process.env.DATABASE_URL = db.databaseUrl;
  ({ prisma } = await import('@/lib/prisma.js'));
  ({ companyHasHistory, retireCompany } = await import('@/modules/company/company-retire.js'));
  ({ createCompanyService } = await import('@/modules/company/company.service.js'));
  ({ deleteAccount } = await import('@/modules/auth/auth.service.js'));
}, 120_000);

afterAll(async () => {
  await stopTestDatabase(db);
});

let counter = 0;
async function seedCompany(opts: { withApplicant: boolean }) {
  const n = ++counter;
  const owner = await prisma.user.create({ data: { email: `owner${n}@example.com`, displayName: 'Owner', role: 'COMPANY_USER' } });
  const company = await prisma.company.create({
    data: {
      slug: `acme-${n}`, legalName: 'Acme Pvt Ltd', displayName: 'Acme', description: 'We build things',
      website: 'https://acme.example', careerHeadline: 'Join us', isCareerPageLive: true,
      members: { create: { userId: owner.id, role: 'OWNER' } },
    },
  });
  const opportunity = await prisma.opportunity.create({
    data: { companyId: company.id, slug: `role-${n}`, title: 'Engineer', type: 'FULL_TIME', workMode: 'REMOTE', experienceLevel: 'MID', status: 'PUBLISHED', publishedAt: new Date() },
  });
  const challenge = await prisma.companyChallenge.create({
    data: { companyId: company.id, title: 'Build a thing', brief: {}, status: 'LIVE', deadline: new Date(Date.now() + 864e5) },
  });
  let builderId: string | null = null;
  if (opts.withApplicant) {
    const builder = await prisma.user.create({ data: { email: `builder${n}@example.com`, displayName: 'Builder' } });
    builderId = builder.id;
    await prisma.application.create({ data: { opportunityId: opportunity.id, builderId: builder.id, stage: 'HIRED' } });
    await prisma.conversation.create({ data: { companyId: company.id, builderId: builder.id } });
  }
  return { owner, company, opportunity, challenge, builderId };
}

describe('retiring a company that other people depend on (BTP-QA-047)', () => {
  it('reports history only when applications, submissions or conversations exist', async () => {
    const empty = await seedCompany({ withApplicant: false });
    const busy = await seedCompany({ withApplicant: true });
    expect(await companyHasHistory(empty.company.id)).toBe(false);
    expect(await companyHasHistory(busy.company.id)).toBe(true);
  });

  it('a plain delete of a company with an application is impossible (the original bug)', async () => {
    const { company } = await seedCompany({ withApplicant: true });
    await expect(prisma.company.delete({ where: { id: company.id } })).rejects.toMatchObject({ code: 'P2003' });
  });

  it('deleteCompany retires it: hidden, scrubbed, archived, members removed, applicants keep their records', async () => {
    const { company, opportunity, challenge, owner, builderId } = await seedCompany({ withApplicant: true });
    const service = createCompanyService({ hasHistory: companyHasHistory, retire: retireCompany });

    await service.deleteCompany(company.id);

    const after = await prisma.company.findUniqueOrThrow({ where: { id: company.id } });
    expect(after.deletedAt).not.toBeNull();
    expect(after.isSuspended).toBe(true); // already hides it from every public query
    expect(after.displayName).toBe('Deleted company');
    expect(after.slug).toBe(`deleted-${company.id}`);
    expect(after.description).toBeNull();
    expect(after.website).toBeNull();
    expect(after.isCareerPageLive).toBe(false);

    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).status).toBe('ARCHIVED');
    expect((await prisma.companyChallenge.findUniqueOrThrow({ where: { id: challenge.id } })).status).toBe('ARCHIVED');
    expect(await prisma.companyMember.count({ where: { companyId: company.id, status: 'ACTIVE' } })).toBe(0);
    expect((await prisma.companyMember.findFirstOrThrow({ where: { userId: owner.id } })).removedAt).not.toBeNull();

    // The applicant's application and conversation still exist.
    expect(await prisma.application.count({ where: { opportunity: { companyId: company.id }, builderId: builderId! } })).toBe(1);
    expect(await prisma.conversation.count({ where: { companyId: company.id } })).toBe(1);
  });

  it('the former sole owner can now delete their account', async () => {
    const { company, owner } = await seedCompany({ withApplicant: true });
    await expect(deleteAccount(owner.id, { currentPassword: '' })).rejects.toMatchObject({ code: 'SOLE_COMPANY_OWNER' });

    await createCompanyService({ hasHistory: companyHasHistory, retire: retireCompany }).deleteCompany(company.id);
    await deleteAccount(owner.id, { currentPassword: '' });

    expect((await prisma.user.findUniqueOrThrow({ where: { id: owner.id } })).status).toBe('DELETED');
  });

  it('a company without history is still removed outright', async () => {
    const { company } = await seedCompany({ withApplicant: false });
    await createCompanyService({ hasHistory: companyHasHistory, retire: retireCompany }).deleteCompany(company.id);
    expect(await prisma.company.findUnique({ where: { id: company.id } })).toBeNull();
  });

  it('active applications still block deletion before anything is retired', async () => {
    const { company, opportunity } = await seedCompany({ withApplicant: false });
    const builder = await prisma.user.create({ data: { email: `active${++counter}@example.com`, displayName: 'Active' } });
    await prisma.application.create({ data: { opportunityId: opportunity.id, builderId: builder.id, stage: 'SHORTLISTED' } });
    const service = createCompanyService({
      hasHistory: companyHasHistory, retire: retireCompany,
      hasActiveApplications: async id => (await prisma.application.count({ where: { opportunity: { companyId: id }, withdrawnAt: null, stage: { notIn: ['HIRED', 'REJECTED'] } } })) > 0,
    });
    await expect(service.deleteCompany(company.id)).rejects.toMatchObject({ code: 'COMPANY_HAS_ACTIVE_APPLICATIONS' });
    expect((await prisma.company.findUniqueOrThrow({ where: { id: company.id } })).deletedAt).toBeNull();
  });
});
