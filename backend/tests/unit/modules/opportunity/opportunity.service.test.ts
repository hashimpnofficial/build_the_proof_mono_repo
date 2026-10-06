import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompanyRole } from '@prisma/client';
import type { Actor } from '@/types/actor.js';
import { anOpportunity } from '../../../fixtures/opportunities.js';
import { aCompany } from '../../../fixtures/companies.js';

vi.mock('@/lib/prisma.js', () => ({
  prisma: {
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn('fake-tx')),
  },
}));

vi.mock('@/modules/opportunity/opportunity.repository.js', () => ({
  create: vi.fn(),
  findById: vi.fn(),
  findByIdWithRelations: vi.fn(),
  findManyByCompanyId: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  replaceSkills: vi.fn(),
  countByOfficeId: vi.fn(),
  groupByCompanyAndStatus: vi.fn(),
  transition: vi.fn(),
  existsEverPublished: vi.fn(),
}));

vi.mock('@/modules/skill/skill.service.js', () => ({
  validateSkillIds: vi.fn(),
}));

vi.mock('@/modules/company/company-office.service.js', () => ({
  findOfficeById: vi.fn(),
}));

vi.mock('@/modules/company/company-member.service.js', () => ({
  hasActiveMembership: vi.fn(),
}));

vi.mock('@/modules/company/company.service.js', () => ({
  findCompanyById: vi.fn(),
}));

vi.mock('@/modules/audit/audit.service.js', () => ({
  record: vi.fn(),
}));

const repo = await import('@/modules/opportunity/opportunity.repository.js');
const { validateSkillIds } = await import('@/modules/skill/skill.service.js');
const { findOfficeById } = await import('@/modules/company/company-office.service.js');
const { hasActiveMembership } = await import('@/modules/company/company-member.service.js');
const { findCompanyById } = await import('@/modules/company/company.service.js');
const auditService = await import('@/modules/audit/audit.service.js');
const {
  createOpportunityService,
  countOpportunitiesByCompany,
  countOpportunitiesReferencingOffice,
  hasPublishedOpportunity,
} = await import('@/modules/opportunity/opportunity.service.js');

async function realP2002OnSlug(): Promise<unknown> {
  const { Prisma } = await import('@prisma/client');
  return new Prisma.PrismaClientKnownRequestError('unique violation', {
    code: 'P2002',
    clientVersion: '5.22.0',
    meta: { target: ['companyId', 'slug'] },
  });
}

function actorWith(role: CompanyRole | null, companyId = 'company-1', userId = 'user-1'): Actor {
  return {
    userId,
    platformRole: 'COMPANY_USER',
    memberships: role ? [{ companyId, role }] : [],
  };
}

const VALID_INPUT = {
  title: 'Backend Engineer',
  type: 'FULL_TIME' as const,
  workMode: 'HYBRID' as const,
  experienceLevel: 'MID' as const,
  headcount: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(validateSkillIds).mockResolvedValue(undefined);
  vi.mocked(findOfficeById).mockResolvedValue(null);
  vi.mocked(hasActiveMembership).mockResolvedValue(true);
});

describe('createOpportunity', () => {
  it('creates with a slug derived from the title', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.create).mockResolvedValue(anOpportunity());

    await service.createOpportunity('company-1', actorWith('RECRUITER'), VALID_INPUT);

    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: 'company-1', slug: 'backend-engineer', title: 'Backend Engineer' }),
    );
  });

  it('COMPENSATION_RANGE_INVALID for a partial compensation set', async () => {
    const service = createOpportunityService();
    await expect(
      service.createOpportunity('company-1', actorWith('RECRUITER'), { ...VALID_INPUT, compensationMin: 100 }),
    ).rejects.toMatchObject({ code: 'COMPENSATION_RANGE_INVALID' });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('COMPENSATION_RANGE_INVALID when min > max', async () => {
    const service = createOpportunityService();
    await expect(
      service.createOpportunity('company-1', actorWith('RECRUITER'), {
        ...VALID_INPUT,
        compensationMin: 500,
        compensationMax: 100,
        compensationCurrency: 'INR',
        compensationPeriod: 'YEARLY',
      }),
    ).rejects.toMatchObject({ code: 'COMPENSATION_RANGE_INVALID' });
  });

  it('BR-77: REFERENCED_ENTITY_NOT_FOUND when officeId belongs to a different company', async () => {
    const service = createOpportunityService();
    vi.mocked(findOfficeById).mockResolvedValue({ id: 'office-9', companyId: 'other-company' } as never);

    await expect(
      service.createOpportunity('company-1', actorWith('RECRUITER'), { ...VALID_INPUT, officeId: 'office-9' }),
    ).rejects.toMatchObject({ code: 'REFERENCED_ENTITY_NOT_FOUND' });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('VR-103: REFERENCED_ENTITY_NOT_FOUND when hiringManagerId is not an active member', async () => {
    const service = createOpportunityService();
    vi.mocked(hasActiveMembership).mockResolvedValue(false);

    await expect(
      service.createOpportunity('company-1', actorWith('RECRUITER'), { ...VALID_INPUT, hiringManagerId: 'user-9' }),
    ).rejects.toMatchObject({ code: 'REFERENCED_ENTITY_NOT_FOUND' });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('validates skills before writing', async () => {
    const service = createOpportunityService();
    const err = Object.assign(new Error('bad skill'), { code: 'REFERENCED_ENTITY_NOT_FOUND' });
    vi.mocked(validateSkillIds).mockRejectedValue(err);

    await expect(
      service.createOpportunity('company-1', actorWith('RECRUITER'), {
        ...VALID_INPUT,
        skills: [{ skillId: 'skill-1', isRequired: true }],
      }),
    ).rejects.toBe(err);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('retries once on a company-scoped slug P2002, then succeeds', async () => {
    const service = createOpportunityService();
    const conflict = await realP2002OnSlug();
    vi.mocked(repo.create).mockRejectedValueOnce(conflict).mockResolvedValueOnce(anOpportunity());

    await service.createOpportunity('company-1', actorWith('RECRUITER'), VALID_INPUT);

    expect(repo.create).toHaveBeenCalledTimes(2);
    const [, secondCallArgs] = vi.mocked(repo.create).mock.calls;
    expect(secondCallArgs![0].slug).not.toBe('backend-engineer');
    expect(secondCallArgs![0].slug).toMatch(/^backend-engineer-/);
  });

  it('409 CONCURRENT_MODIFICATION after exhausting slug retries', async () => {
    const service = createOpportunityService();
    const conflict = await realP2002OnSlug();
    vi.mocked(repo.create).mockRejectedValue(conflict);

    await expect(service.createOpportunity('company-1', actorWith('RECRUITER'), VALID_INPUT)).rejects.toMatchObject({
      code: 'CONCURRENT_MODIFICATION',
    });
    expect(repo.create).toHaveBeenCalledTimes(5);
  });

  it('a non-slug error is not retried and propagates as-is', async () => {
    const service = createOpportunityService();
    const other = new Error('boom');
    vi.mocked(repo.create).mockRejectedValue(other);

    await expect(service.createOpportunity('company-1', actorWith('RECRUITER'), VALID_INPUT)).rejects.toBe(other);
    expect(repo.create).toHaveBeenCalledTimes(1);
  });
});

describe('getOpportunity', () => {
  it('OPPORTUNITY_NOT_FOUND for an unknown id', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(null);

    await expect(service.getOpportunity(actorWith('VIEWER'), 'ghost')).rejects.toMatchObject({
      code: 'OPPORTUNITY_NOT_FOUND',
    });
  });

  it('OPPORTUNITY_FORBIDDEN for an actor below VIEWER in the owning company', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity());

    await expect(service.getOpportunity(actorWith(null), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_FORBIDDEN',
    });
  });

  it('returns the opportunity for a VIEWER of the owning company', async () => {
    const service = createOpportunityService();
    const opportunity = anOpportunity();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(opportunity);

    const result = await service.getOpportunity(actorWith('VIEWER'), 'opportunity-1');
    expect(result).toBe(opportunity);
  });
});

describe('listOpportunities', () => {
  it('requests limit+1 and reports hasMore:false when exactly limit rows return', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findManyByCompanyId).mockResolvedValue([anOpportunity()]);

    const page = await service.listOpportunities('company-1', { sort: 'createdAt', limit: 1 });

    expect(repo.findManyByCompanyId).toHaveBeenCalledWith(expect.objectContaining({ companyId: 'company-1', limit: 2 }));
    expect(page.hasMore).toBe(false);
    expect(page.nextCursor).toBeNull();
    expect(page.items).toHaveLength(1);
  });

  it('reports hasMore:true and a cursor when limit+1 rows return', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findManyByCompanyId).mockResolvedValue([
      anOpportunity({ id: 'o1' }),
      anOpportunity({ id: 'o2' }),
    ]);

    const page = await service.listOpportunities('company-1', { sort: 'createdAt', limit: 1 });

    expect(page.hasMore).toBe(true);
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).not.toBeNull();
  });

  it('uses the injected countApplications batch stub for applicationCount/newApplicationCount', async () => {
    const countApplications = vi.fn().mockResolvedValue(new Map([['o1', { total: 4, new: 2 }]]));
    const service = createOpportunityService({ countApplications });
    vi.mocked(repo.findManyByCompanyId).mockResolvedValue([anOpportunity({ id: 'o1' })]);

    const page = await service.listOpportunities('company-1', { sort: 'createdAt', limit: 20 });

    expect(countApplications).toHaveBeenCalledWith(['o1']);
    expect(page.items[0]!.applicationCount).toBe(4);
    expect(page.items[0]!.newApplicationCount).toBe(2);
  });

  it('defaults applicationCount/newApplicationCount to 0 without an injected stub', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findManyByCompanyId).mockResolvedValue([anOpportunity({ id: 'o1' })]);

    const page = await service.listOpportunities('company-1', { sort: 'createdAt', limit: 20 });

    expect(page.items[0]!.applicationCount).toBe(0);
    expect(page.items[0]!.newApplicationCount).toBe(0);
  });
});

describe('updateOpportunity', () => {
  it('clears optional salary fields and office explicitly without retaining stale values', async () => {
    const existing = {...anOpportunity(), company:aCompany(), office:null, hiringManager:null, skills:[], compensationMin:50000, compensationMax:90000, compensationCurrency:'INR', compensationPeriod:'MONTHLY' as const};
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(existing);
    vi.mocked(repo.update).mockResolvedValue(existing);
    const clear={compensationMin:null,compensationMax:null,compensationCurrency:null,compensationPeriod:null,officeId:null,applicationDeadline:null};
    await createOpportunityService().updateOpportunity(actorWith('RECRUITER'),existing.id,clear);
    expect(repo.update).toHaveBeenCalledWith(existing.id,expect.objectContaining(clear));
  });

  it('OPPORTUNITY_NOT_FOUND for an unknown id', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(null);

    await expect(service.updateOpportunity(actorWith('RECRUITER'), 'ghost', {})).rejects.toMatchObject({
      code: 'OPPORTUNITY_NOT_FOUND',
    });
  });

  it('OPPORTUNITY_FORBIDDEN for an actor below RECRUITER and not the named hiring manager', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ hiringManagerId: 'someone-else' }));

    await expect(
      service.updateOpportunity(actorWith('HIRING_MANAGER'), 'opportunity-1', { title: 'New Title Here' }),
    ).rejects.toMatchObject({ code: 'OPPORTUNITY_FORBIDDEN' });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('BR-76: OPPORTUNITY_INVALID_TRANSITION when editing an ARCHIVED opportunity', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'ARCHIVED' }));

    await expect(
      service.updateOpportunity(actorWith('RECRUITER'), 'opportunity-1', { locationText: 'Remote' }),
    ).rejects.toMatchObject({ code: 'OPPORTUNITY_INVALID_TRANSITION' });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('VR-104: OPPORTUNITY_FIELD_FROZEN when changing type on a PUBLISHED opportunity', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'PUBLISHED', type: 'FULL_TIME' }));

    await expect(
      service.updateOpportunity(actorWith('RECRUITER'), 'opportunity-1', { type: 'PART_TIME' }),
    ).rejects.toMatchObject({ code: 'OPPORTUNITY_FIELD_FROZEN', details: { frozenFields: ['type'] } });
  });

  it('VR-104: OPPORTUNITY_FIELD_FROZEN when changing title on a PUBLISHED opportunity', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(
      anOpportunity({ status: 'PUBLISHED', title: 'Backend Engineer' }),
    );

    await expect(
      service.updateOpportunity(actorWith('RECRUITER'), 'opportunity-1', { title: 'Senior Backend Engineer' }),
    ).rejects.toMatchObject({ code: 'OPPORTUNITY_FIELD_FROZEN', details: { frozenFields: ['title'] } });
  });

  it('a PUBLISHED opportunity accepts a non-frozen field edit, unfrozen', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(
      anOpportunity({ status: 'PUBLISHED', type: 'FULL_TIME', title: 'Backend Engineer' }),
    );
    vi.mocked(repo.update).mockResolvedValue(anOpportunity({ status: 'PUBLISHED' }));

    await service.updateOpportunity(actorWith('RECRUITER'), 'opportunity-1', { locationText: 'Remote' });

    expect(repo.update).toHaveBeenCalledWith('opportunity-1', { locationText: 'Remote' }, 'fake-tx');
  });

  it('every edit to a PUBLISHED opportunity is audited, in the same transaction', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'PUBLISHED' }));
    vi.mocked(repo.update).mockResolvedValue(anOpportunity({ status: 'PUBLISHED', locationText: 'Remote' }));

    await service.updateOpportunity(actorWith('RECRUITER'), 'opportunity-1', { locationText: 'Remote' });

    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'opportunity.updated',
        entityType: 'Opportunity',
        entityId: 'opportunity-1',
      }),
      'fake-tx',
    );
  });

  it('a DRAFT opportunity edit is not audited', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'DRAFT' }));
    vi.mocked(repo.update).mockResolvedValue(anOpportunity({ status: 'DRAFT', locationText: 'Remote' }));

    await service.updateOpportunity(actorWith('RECRUITER'), 'opportunity-1', { locationText: 'Remote' });

    expect(auditService.record).not.toHaveBeenCalled();
    expect(repo.update).toHaveBeenCalledWith('opportunity-1', { locationText: 'Remote' });
  });

  it('BR-72: an unrelated field edit is validated against the existing (already-valid) compensation shape', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(
      anOpportunity({ compensationMin: 100, compensationMax: 200, compensationCurrency: 'INR', compensationPeriod: 'YEARLY' }),
    );
    vi.mocked(repo.update).mockResolvedValue(anOpportunity());

    await service.updateOpportunity(actorWith('RECRUITER'), 'opportunity-1', { locationText: 'Remote' });

    expect(repo.update).toHaveBeenCalledWith('opportunity-1', { locationText: 'Remote' });
  });

  it('BR-72: rejects when the update would make the merged shape invalid', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ compensationMin: null, compensationMax: null }));
    vi.mocked(repo.update).mockResolvedValue(anOpportunity());

    await expect(
      service.updateOpportunity(actorWith('RECRUITER'), 'opportunity-1', { compensationMin: 100 }),
    ).rejects.toMatchObject({ code: 'COMPENSATION_RANGE_INVALID' });
  });

  it('regenerates the slug on a title change, retrying on a P2002', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'DRAFT', title: 'Backend Engineer' }));
    const conflict = await realP2002OnSlug();
    vi.mocked(repo.update).mockRejectedValueOnce(conflict).mockResolvedValueOnce(anOpportunity());

    await service.updateOpportunity(actorWith('RECRUITER'), 'opportunity-1', { title: 'Senior Backend Engineer' });

    expect(repo.update).toHaveBeenCalledTimes(2);
    const [, secondCall] = vi.mocked(repo.update).mock.calls;
    expect(secondCall![1]).toMatchObject({ title: 'Senior Backend Engineer' });
    expect((secondCall![1] as { slug: string }).slug).toMatch(/^senior-backend-engineer/);
  });
});

describe('deleteOpportunity', () => {
  it('OPPORTUNITY_NOT_FOUND for an unknown id', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(null);

    await expect(service.deleteOpportunity(actorWith('RECRUITER'), 'ghost')).rejects.toMatchObject({
      code: 'OPPORTUNITY_NOT_FOUND',
    });
  });

  it('OPPORTUNITY_FORBIDDEN below RECRUITER', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity());

    await expect(service.deleteOpportunity(actorWith('VIEWER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_FORBIDDEN',
    });
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('OPPORTUNITY_INVALID_TRANSITION for a non-DRAFT opportunity', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'PUBLISHED' }));

    await expect(service.deleteOpportunity(actorWith('RECRUITER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_INVALID_TRANSITION',
    });
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('removes a DRAFT opportunity', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'DRAFT' }));
    vi.mocked(repo.remove).mockResolvedValue(anOpportunity());

    await service.deleteOpportunity(actorWith('RECRUITER'), 'opportunity-1');
    expect(repo.remove).toHaveBeenCalledWith('opportunity-1');
  });
});

describe('replaceSkills', () => {
  it('OPPORTUNITY_NOT_FOUND for an unknown id', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(null);

    await expect(service.replaceSkills(actorWith('RECRUITER'), 'ghost', [])).rejects.toMatchObject({
      code: 'OPPORTUNITY_NOT_FOUND',
    });
  });

  it('OPPORTUNITY_FORBIDDEN below RECRUITER', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity());

    await expect(service.replaceSkills(actorWith('VIEWER'), 'opportunity-1', [])).rejects.toMatchObject({
      code: 'OPPORTUNITY_FORBIDDEN',
    });
    expect(repo.replaceSkills).not.toHaveBeenCalled();
  });

  it('validates skill ids, then replaces the set', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity());
    vi.mocked(repo.replaceSkills).mockResolvedValue(anOpportunity());
    const skills = [{ skillId: 'skill-1', isRequired: true }];

    await service.replaceSkills(actorWith('RECRUITER'), 'opportunity-1', skills);

    expect(validateSkillIds).toHaveBeenCalledWith(['skill-1']);
    expect(repo.replaceSkills).toHaveBeenCalledWith('opportunity-1', skills);
  });
});

describe('countOpportunitiesReferencingOffice', () => {
  it('delegates to the repository', async () => {
    vi.mocked(repo.countByOfficeId).mockResolvedValue(3);
    await expect(countOpportunitiesReferencingOffice('office-1')).resolves.toBe(3);
    expect(repo.countByOfficeId).toHaveBeenCalledWith('office-1');
  });
});

describe('countOpportunitiesByCompany', () => {
  it('returns an empty map without querying for an empty id list', async () => {
    const result = await countOpportunitiesByCompany([]);
    expect(result.size).toBe(0);
    expect(repo.groupByCompanyAndStatus).not.toHaveBeenCalled();
  });

  it('aggregates total and published counts per company', async () => {
    vi.mocked(repo.groupByCompanyAndStatus).mockResolvedValue([
      { companyId: 'c1', status: 'DRAFT', _count: { _all: 2 } },
      { companyId: 'c1', status: 'PUBLISHED', _count: { _all: 3 } },
      { companyId: 'c2', status: 'PUBLISHED', _count: { _all: 1 } },
    ] as never);

    const result = await countOpportunitiesByCompany(['c1', 'c2']);

    expect(result.get('c1')).toEqual({ total: 5, published: 3 });
    expect(result.get('c2')).toEqual({ total: 1, published: 1 });
  });
});

const PUBLISHABLE = anOpportunity({
  status: 'DRAFT',
  description: 'x'.repeat(100),
  workMode: 'REMOTE',
  officeId: null,
  office: null,
  skills: [
    {
      opportunityId: 'opportunity-1',
      skillId: 'skill-1',
      isRequired: true,
      skill: { id: 'skill-1', slug: 'typescript', name: 'TypeScript' },
    },
  ],
});

describe('publishOpportunity', () => {
  it('OPPORTUNITY_NOT_FOUND for an unknown id', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(null);

    await expect(service.publishOpportunity(actorWith('RECRUITER'), 'ghost')).rejects.toMatchObject({
      code: 'OPPORTUNITY_NOT_FOUND',
    });
  });

  it('OPPORTUNITY_FORBIDDEN below RECRUITER', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(PUBLISHABLE);

    await expect(service.publishOpportunity(actorWith('VIEWER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_FORBIDDEN',
    });
    expect(findCompanyById).not.toHaveBeenCalled();
  });

  it('OPPORTUNITY_INVALID_TRANSITION for a non-DRAFT opportunity', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'PUBLISHED' }));

    await expect(service.publishOpportunity(actorWith('RECRUITER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_INVALID_TRANSITION',
    });
    expect(findCompanyById).not.toHaveBeenCalled();
  });

  it('AC-2 (111): 403 COMPANY_SUSPENDED takes priority over verification status', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(PUBLISHABLE);
    vi.mocked(findCompanyById).mockResolvedValue(aCompany({ isSuspended: true }));

    await expect(service.publishOpportunity(actorWith('RECRUITER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'COMPANY_SUSPENDED',
    });
  });


  it('AC-3: 422 OPPORTUNITY_INCOMPLETE lists every unmet condition at once', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(
      anOpportunity({ status: 'DRAFT', description: null, workMode: 'ON_SITE', officeId: null, office: null, skills: [] }),
    );
    vi.mocked(findCompanyById).mockResolvedValue(aCompany({ }));

    await expect(service.publishOpportunity(actorWith('RECRUITER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_INCOMPLETE',
      details: {
        unmet: [
          { field: 'description', rule: 'minLength', expected: 100, actual: 0 },
          { field: 'skills', rule: 'minItems', expected: 1, actual: 0 },
          { field: 'officeId', rule: 'requiredForWorkMode', workMode: 'ON_SITE' },
        ],
      },
    });
  });

  it('AC-10: a REMOTE opportunity with no officeId does not trip the office rule', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(PUBLISHABLE);
    vi.mocked(findCompanyById).mockResolvedValue(aCompany({ }));
    vi.mocked(repo.transition).mockResolvedValue(anOpportunity({ status: 'PUBLISHED' }));

    await service.publishOpportunity(actorWith('RECRUITER'), 'opportunity-1');
    expect(repo.transition).toHaveBeenCalledWith('opportunity-1', { status: 'PUBLISHED', publishedAt: expect.any(Date) });
  });

  it('422 OPPORTUNITY_DEADLINE_PASSED when the deadline is in the past', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue({
      ...PUBLISHABLE,
      applicationDeadline: new Date('2020-01-01'),
    });
    vi.mocked(findCompanyById).mockResolvedValue(aCompany({ }));

    await expect(service.publishOpportunity(actorWith('RECRUITER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_DEADLINE_PASSED',
    });
  });

  it('sets status PUBLISHED and publishedAt on success', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(PUBLISHABLE);
    vi.mocked(findCompanyById).mockResolvedValue(aCompany({ }));
    vi.mocked(repo.transition).mockResolvedValue(anOpportunity({ status: 'PUBLISHED' }));

    const result = await service.publishOpportunity(actorWith('RECRUITER'), 'opportunity-1');
    expect(result.status).toBe('PUBLISHED');
    expect(repo.transition).toHaveBeenCalledWith('opportunity-1', { status: 'PUBLISHED', publishedAt: expect.any(Date) });
  });
});

describe('closeOpportunity', () => {
  it('OPPORTUNITY_INVALID_TRANSITION for a non-PUBLISHED opportunity', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'DRAFT' }));

    await expect(service.closeOpportunity(actorWith('RECRUITER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_INVALID_TRANSITION',
    });
  });

  it('AC-6/BR-74: PUBLISHED -> CLOSED sets closedAt', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'PUBLISHED' }));
    vi.mocked(repo.transition).mockResolvedValue(anOpportunity({ status: 'CLOSED' }));

    const result = await service.closeOpportunity(actorWith('RECRUITER'), 'opportunity-1');
    expect(result.status).toBe('CLOSED');
    expect(repo.transition).toHaveBeenCalledWith('opportunity-1', { status: 'CLOSED', closedAt: expect.any(Date) });
  });

  it('OPPORTUNITY_FORBIDDEN below RECRUITER', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'PUBLISHED' }));

    await expect(service.closeOpportunity(actorWith('VIEWER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_FORBIDDEN',
    });
    expect(repo.transition).not.toHaveBeenCalled();
  });
});

describe('archiveOpportunity', () => {
  it('OPPORTUNITY_INVALID_TRANSITION for a non-CLOSED opportunity', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'PUBLISHED' }));

    await expect(service.archiveOpportunity(actorWith('RECRUITER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_INVALID_TRANSITION',
    });
  });

  it('BR-75: CLOSED -> ARCHIVED sets archivedAt', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'CLOSED' }));
    vi.mocked(repo.transition).mockResolvedValue(anOpportunity({ status: 'ARCHIVED' }));

    const result = await service.archiveOpportunity(actorWith('RECRUITER'), 'opportunity-1');
    expect(result.status).toBe('ARCHIVED');
    expect(repo.transition).toHaveBeenCalledWith('opportunity-1', { status: 'ARCHIVED', archivedAt: expect.any(Date) });
  });
});

describe('restoreOpportunity', () => {
  it('OPPORTUNITY_INVALID_TRANSITION for a non-ARCHIVED opportunity', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'CLOSED' }));

    await expect(service.restoreOpportunity(actorWith('RECRUITER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_INVALID_TRANSITION',
    });
  });

  it('ARCHIVED -> CLOSED, without touching archivedAt', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity({ status: 'ARCHIVED' }));
    vi.mocked(repo.transition).mockResolvedValue(anOpportunity({ status: 'CLOSED' }));

    const result = await service.restoreOpportunity(actorWith('RECRUITER'), 'opportunity-1');
    expect(result.status).toBe('CLOSED');
    expect(repo.transition).toHaveBeenCalledWith('opportunity-1', { status: 'CLOSED' });
  });
});

describe('duplicateOpportunity', () => {
  it('OPPORTUNITY_NOT_FOUND for an unknown id', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(null);

    await expect(service.duplicateOpportunity(actorWith('RECRUITER'), 'ghost')).rejects.toMatchObject({
      code: 'OPPORTUNITY_NOT_FOUND',
    });
  });

  it('OPPORTUNITY_FORBIDDEN below RECRUITER', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(anOpportunity());

    await expect(service.duplicateOpportunity(actorWith('VIEWER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'OPPORTUNITY_FORBIDDEN',
    });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('AC-8: creates a fresh DRAFT copy with a regenerated slug, carrying skills', async () => {
    const service = createOpportunityService();
    const original = anOpportunity({
      status: 'ARCHIVED',
      slug: 'backend-engineer',
      title: 'Backend Engineer',
      officeId: null,
      office: null,
      skills: [
        {
          opportunityId: 'opportunity-1',
          skillId: 'skill-1',
          isRequired: true,
          skill: { id: 'skill-1', slug: 'typescript', name: 'TypeScript' },
        },
      ],
    });
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(original);
    vi.mocked(repo.create).mockResolvedValue(anOpportunity({ status: 'DRAFT', slug: 'backend-engineer-ab12cd' }));

    const result = await service.duplicateOpportunity(actorWith('RECRUITER'), 'opportunity-1');

    expect(result.status).toBe('DRAFT');
    const [createArgs] = vi.mocked(repo.create).mock.calls[0]!;
    expect(createArgs.title).toBe('Backend Engineer');
    expect(createArgs.skills).toEqual([{ skillId: 'skill-1', isRequired: true }]);
    expect(createArgs.companyId).toBe(original.companyId);
  });

  it('regenerates the slug with a suffix since the original slug is already taken', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(
      anOpportunity({ slug: 'backend-engineer', officeId: null, office: null }),
    );
    const conflict = await realP2002OnSlug();
    vi.mocked(repo.create).mockRejectedValueOnce(conflict).mockResolvedValueOnce(anOpportunity({ status: 'DRAFT' }));

    await service.duplicateOpportunity(actorWith('RECRUITER'), 'opportunity-1');

    expect(repo.create).toHaveBeenCalledTimes(2);
    const [, secondCall] = vi.mocked(repo.create).mock.calls;
    expect(secondCall![0].slug).toMatch(/^backend-engineer-/);
  });

  it('re-validates officeId/hiringManagerId/skills rather than trusting the original', async () => {
    const service = createOpportunityService();
    vi.mocked(repo.findByIdWithRelations).mockResolvedValue(
      anOpportunity({ officeId: 'office-9', hiringManagerId: 'user-9' }),
    );
    vi.mocked(findOfficeById).mockResolvedValue({ id: 'office-9', companyId: 'other-company' } as never);

    await expect(service.duplicateOpportunity(actorWith('RECRUITER'), 'opportunity-1')).rejects.toMatchObject({
      code: 'REFERENCED_ENTITY_NOT_FOUND',
    });
    expect(repo.create).not.toHaveBeenCalled();
  });
});

describe('hasPublishedOpportunity', () => {
  it('delegates to the repository', async () => {
    vi.mocked(repo.existsEverPublished).mockResolvedValue(true);
    await expect(hasPublishedOpportunity('company-1')).resolves.toBe(true);
    expect(repo.existsEverPublished).toHaveBeenCalledWith('company-1');
  });
});
