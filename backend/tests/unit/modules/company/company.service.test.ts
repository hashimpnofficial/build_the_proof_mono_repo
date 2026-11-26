import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aCompany } from '../../../fixtures/companies.js';

vi.mock('@/lib/prisma.js', () => ({
  prisma: {
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn('fake-tx')),
  },
}));

vi.mock('@/modules/company/company.repository.js', () => ({
  create: vi.fn(),
  addOwner: vi.fn(),
  findById: vi.fn(),
  findByIdWithActiveMemberCount: vi.fn(),
  findManyByIdWithActiveMemberCount: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('@/lib/users.js', () => ({
  promoteBuilderToCompanyUser: vi.fn(),
}));

vi.mock('@/modules/audit/audit.service.js', () => ({
  record: vi.fn(),
}));

const repo = await import('@/modules/company/company.repository.js');
const { promoteBuilderToCompanyUser } = await import('@/lib/users.js');
const auditService = await import('@/modules/audit/audit.service.js');
const { createCompanyService } = await import('@/modules/company/company.service.js');

// isUniqueConstraintOn checks `instanceof Prisma.PrismaClientKnownRequestError`,
// so the rejection must be constructed via the real class, not a plain Error.
async function realP2002OnSlug(): Promise<unknown> {
  const { Prisma } = await import('@prisma/client');
  return new Prisma.PrismaClientKnownRequestError('unique violation', {
    code: 'P2002',
    clientVersion: '5.22.0',
    meta: { target: ['slug'] },
  });
}

function anActor(overrides: Partial<{ userId: string; platformRole: string; memberships: Array<{ companyId: string; role: string }> }> = {}) {
  return {
    userId: 'user-1',
    platformRole: 'BUILDER',
    memberships: [],
    ...overrides,
  } as Parameters<ReturnType<typeof createCompanyService>['getCompany']>[0];
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createCompany', () => {
  it('AC-1: creates the company at UNVERIFIED, adds the creator as OWNER, and promotes BUILDER -> COMPANY_USER', async () => {
    const service = createCompanyService();
    const created = aCompany({ id: 'c1', slug: 'orbit-commerce', displayName: 'Orbit Commerce' });
    vi.mocked(repo.create).mockResolvedValue(created);
    vi.mocked(repo.addOwner).mockResolvedValue({} as never);

    const result = await service.createCompany(anActor(), {
      legalName: 'Orbit Commerce Private Limited',
      displayName: 'Orbit Commerce',
    });

    expect(result.company).toBe(created);
    expect(result.memberCount).toBe(1);
    expect(result.yourRole).toBe('OWNER');

    const [createArgs] = vi.mocked(repo.create).mock.calls[0]!;
    expect(createArgs.slug).toBe('orbit-commerce');
    expect(repo.addOwner).toHaveBeenCalledWith('c1', 'user-1', 'fake-tx');
    expect(promoteBuilderToCompanyUser).toHaveBeenCalledWith('user-1', 'fake-tx');
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: 'user-1', action: 'company.created', entityType: 'Company', entityId: 'c1' }),
      'fake-tx',
    );
  });

  it('AC-2: a MENTOR creating a company still calls the atomic promote-if-BUILDER helper (the guard lives in the query, not here)', async () => {
    const service = createCompanyService();
    vi.mocked(repo.create).mockResolvedValue(aCompany());
    vi.mocked(repo.addOwner).mockResolvedValue({} as never);

    await service.createCompany(anActor({ platformRole: 'MENTOR' }), {
      legalName: 'Orbit Commerce Private Limited',
      displayName: 'Orbit Commerce',
    });

    expect(promoteBuilderToCompanyUser).toHaveBeenCalledWith('user-1', 'fake-tx');
  });

  it('AC-3: two callers with the same displayName each get distinct slugs — retries on P2002(slug) with a suffix', async () => {
    const service = createCompanyService();
    const conflict = await realP2002OnSlug();
    vi.mocked(repo.create).mockRejectedValueOnce(conflict).mockResolvedValueOnce(aCompany());
    vi.mocked(repo.addOwner).mockResolvedValue({} as never);

    await service.createCompany(anActor(), { legalName: 'Orbit Commerce', displayName: 'Orbit Commerce' });

    expect(repo.create).toHaveBeenCalledTimes(2);
    const [firstArgs] = vi.mocked(repo.create).mock.calls[0]!;
    const [secondArgs] = vi.mocked(repo.create).mock.calls[1]!;
    expect(firstArgs.slug).toBe('orbit-commerce');
    expect(secondArgs.slug).toMatch(/^orbit-commerce-[a-zA-Z0-9_-]{6}$/);
  });

  it('409 COMPANY_SLUG_TAKEN after 5 failed attempts', async () => {
    const service = createCompanyService();
    const conflict = await realP2002OnSlug();
    vi.mocked(repo.create).mockRejectedValue(conflict);

    await expect(
      service.createCompany(anActor(), { legalName: 'Orbit Commerce', displayName: 'Orbit Commerce' }),
    ).rejects.toMatchObject({ code: 'COMPANY_SLUG_TAKEN' });
    expect(repo.create).toHaveBeenCalledTimes(5);
  });

  it('a non-slug error is not retried and propagates as-is', async () => {
    const service = createCompanyService();
    const otherError = new Error('boom');
    vi.mocked(repo.create).mockRejectedValue(otherError);

    await expect(
      service.createCompany(anActor(), { legalName: 'Orbit Commerce', displayName: 'Orbit Commerce' }),
    ).rejects.toBe(otherError);
    expect(repo.create).toHaveBeenCalledTimes(1);
  });
});

describe('getCompany', () => {
  it('returns the company with memberCount and the actor’s role', async () => {
    const service = createCompanyService();
    const company = { ...aCompany({ id: 'c1' }), _count: { members: 3 } };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(company);

    const result = await service.getCompany(anActor({ memberships: [{ companyId: 'c1', role: 'ADMIN' }] }), 'c1');

    expect(result.memberCount).toBe(3);
    expect(result.yourRole).toBe('ADMIN');
  });

  it('throws COMPANY_NOT_FOUND for an unknown id', async () => {
    const service = createCompanyService();
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(null);

    await expect(service.getCompany(anActor(), 'ghost')).rejects.toMatchObject({ code: 'COMPANY_NOT_FOUND' });
  });

  it('yourRole is null when the actor has no membership row for this company', async () => {
    const service = createCompanyService();
    const company = { ...aCompany({ id: 'c1' }), _count: { members: 1 } };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(company);

    const result = await service.getCompany(anActor({ platformRole: 'PARTNER' }), 'c1');
    expect(result.yourRole).toBeNull();
  });
});

describe('listCompanies', () => {
  it('AC-8: returns companies the actor belongs to, independently of each other', async () => {
    const service = createCompanyService();
    const companyA = { ...aCompany({ id: 'a', createdAt: new Date('2026-08-01') }), _count: { members: 1 } };
    const companyB = { ...aCompany({ id: 'b', createdAt: new Date('2026-08-02') }), _count: { members: 2 } };
    vi.mocked(repo.findManyByIdWithActiveMemberCount).mockResolvedValue([companyB, companyA]);

    const result = await service.listCompanies(
      anActor({
        memberships: [
          { companyId: 'a', role: 'OWNER' },
          { companyId: 'b', role: 'OWNER' },
        ],
      }),
      { limit: 20 },
    );

    expect(result.items).toHaveLength(2);
    expect(result.items.map((i) => i.company.id)).toEqual(['b', 'a']);
    expect(result.items.every((i) => i.yourRole === 'OWNER')).toBe(true);
    expect(result.hasMore).toBe(false);
  });

  it('short-circuits without querying the repository when the actor has no memberships', async () => {
    const service = createCompanyService();
    const result = await service.listCompanies(anActor(), { limit: 20 });

    expect(result).toEqual({ items: [], nextCursor: null, hasMore: false });
    expect(repo.findManyByIdWithActiveMemberCount).not.toHaveBeenCalled();
  });

  it('paginates: an extra row reveals hasMore and a nextCursor is emitted', async () => {
    const service = createCompanyService();
    const rows = Array.from({ length: 3 }, (_, i) => ({
      ...aCompany({ id: `c${i}`, createdAt: new Date(2026, 7, i + 1) }),
      _count: { members: 1 },
    }));
    vi.mocked(repo.findManyByIdWithActiveMemberCount).mockResolvedValue(rows);

    const result = await service.listCompanies(
      anActor({ memberships: rows.map((r) => ({ companyId: r.id, role: 'VIEWER' })) }),
      { limit: 2 },
    );

    expect(result.items).toHaveLength(2);
    expect(result.hasMore).toBe(true);
    expect(typeof result.nextCursor).toBe('string');
  });
});

describe('updateCompany', () => {
  it('throws COMPANY_NOT_FOUND for an unknown id', async () => {
    const service = createCompanyService();
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(null);

    await expect(service.updateCompany(anActor(), 'ghost', { legalName: 'X Corp' })).rejects.toMatchObject({
      code: 'COMPANY_NOT_FOUND',
    });
  });

  it('leaves the slug untouched when displayName is not part of the update', async () => {
    const service = createCompanyService();
    const existing = { ...aCompany({ id: 'c1', slug: 'orbit-commerce' }), _count: { members: 1 } };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(existing);
    vi.mocked(repo.update).mockResolvedValue(aCompany({ id: 'c1', legalName: 'New Legal Name' }));

    await service.updateCompany(anActor(), 'c1', { legalName: 'New Legal Name' });

    const [, updateData] = vi.mocked(repo.update).mock.calls[0]!;
    expect(updateData).not.toHaveProperty('slug');
  });

  it('regenerates the slug when displayName changes and the slug is not yet frozen', async () => {
    const service = createCompanyService();
    const existing = {
      ...aCompany({ id: 'c1', slug: 'orbit-commerce', displayName: 'Orbit Commerce' }),
      _count: { members: 1 },
    };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(existing);
    vi.mocked(repo.update).mockResolvedValue(aCompany({ id: 'c1', slug: 'orbit-labs', displayName: 'Orbit Labs' }));

    await service.updateCompany(anActor(), 'c1', { displayName: 'Orbit Labs' });

    const [, updateData] = vi.mocked(repo.update).mock.calls[0]!;
    expect(updateData).toMatchObject({ slug: 'orbit-labs', displayName: 'Orbit Labs' });
  });

  it('409 COMPANY_SLUG_IMMUTABLE when displayName changes after the company has published an opportunity', async () => {
    const service = createCompanyService({ hasPublishedOpportunity: async () => true });
    const existing = {
      ...aCompany({ id: 'c1', slug: 'orbit-commerce', displayName: 'Orbit Commerce' }),
      _count: { members: 1 },
    };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(existing);

    await expect(service.updateCompany(anActor(), 'c1', { displayName: 'Orbit Labs' })).rejects.toMatchObject({
      code: 'COMPANY_SLUG_IMMUTABLE',
      details: { reason: 'has_published_opportunities' },
    });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('does not consult hasPublishedOpportunity when displayName is unchanged', async () => {
    const hasPublishedOpportunity = vi.fn(async () => true);
    const service = createCompanyService({ hasPublishedOpportunity });
    const existing = { ...aCompany({ id: 'c1', displayName: 'Orbit Commerce' }), _count: { members: 1 } };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(existing);
    vi.mocked(repo.update).mockResolvedValue(aCompany({ id: 'c1' }));

    await service.updateCompany(anActor(), 'c1', { legalName: 'New Legal Name' });

    expect(hasPublishedOpportunity).not.toHaveBeenCalled();
  });

  it('retries the slug on P2002 the same way create does', async () => {
    const service = createCompanyService();
    const existing = {
      ...aCompany({ id: 'c1', slug: 'orbit-commerce', displayName: 'Orbit Commerce' }),
      _count: { members: 1 },
    };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(existing);
    const conflict = await realP2002OnSlug();
    vi.mocked(repo.update).mockRejectedValueOnce(conflict).mockResolvedValueOnce(aCompany({ id: 'c1' }));

    await service.updateCompany(anActor(), 'c1', { displayName: 'Orbit Labs' });

    expect(repo.update).toHaveBeenCalledTimes(2);
  });
});

describe('deleteCompany', () => {
  it('throws COMPANY_NOT_FOUND for an unknown id', async () => {
    const service = createCompanyService();
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(service.deleteCompany('ghost')).rejects.toMatchObject({ code: 'COMPANY_NOT_FOUND' });
  });

  it('409 COMPANY_HAS_ACTIVE_APPLICATIONS when the injected check reports one', async () => {
    const service = createCompanyService({ hasActiveApplications: async () => true });
    vi.mocked(repo.findById).mockResolvedValue(aCompany({ id: 'c1' }));

    await expect(service.deleteCompany('c1')).rejects.toMatchObject({ code: 'COMPANY_HAS_ACTIVE_APPLICATIONS' });
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('deletes when there are no active applications', async () => {
    const service = createCompanyService();
    vi.mocked(repo.findById).mockResolvedValue(aCompany({ id: 'c1' }));
    vi.mocked(repo.remove).mockResolvedValue(aCompany({ id: 'c1' }));

    await service.deleteCompany('c1');
    expect(repo.remove).toHaveBeenCalledWith('c1');
  });

  it('retires instead of deleting when applicants, entrants or conversations depend on it (BTP-QA-047)', async () => {
    const retire = vi.fn().mockResolvedValue(undefined);
    const service = createCompanyService({ hasHistory: async () => true, retire });
    vi.mocked(repo.findById).mockResolvedValue(aCompany({ id: 'c1' }));

    await service.deleteCompany('c1');

    expect(retire).toHaveBeenCalledWith('c1');
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('still refuses while a candidate is mid-pipeline, even if it has history', async () => {
    const retire = vi.fn();
    const service = createCompanyService({ hasActiveApplications: async () => true, hasHistory: async () => true, retire });
    vi.mocked(repo.findById).mockResolvedValue(aCompany({ id: 'c1' }));

    await expect(service.deleteCompany('c1')).rejects.toMatchObject({ code: 'COMPANY_HAS_ACTIVE_APPLICATIONS' });
    expect(retire).not.toHaveBeenCalled();
  });
});

function aFakeFileService() {
  return {
    createUpload: vi.fn(),
    completeUpload: vi.fn(),
    resolveUrl: vi.fn(),
  };
}

describe('logoUrl resolution (embedded in every DTO-producing method)', () => {
  it('is null when no fileService is configured, even if logoObjectId is set', async () => {
    const service = createCompanyService();
    const company = { ...aCompany({ id: 'c1', logoObjectId: 'obj-1' }), _count: { members: 1 } };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(company);

    const result = await service.getCompany(anActor(), 'c1');
    expect(result.logoUrl).toBeNull();
  });

  it('is null when logoObjectId is not set, even with a fileService configured', async () => {
    const fileService = aFakeFileService();
    const service = createCompanyService({ fileService });
    const company = { ...aCompany({ id: 'c1', logoObjectId: null }), _count: { members: 1 } };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(company);

    const result = await service.getCompany(anActor(), 'c1');
    expect(result.logoUrl).toBeNull();
    expect(fileService.resolveUrl).not.toHaveBeenCalled();
  });

  it('resolves through fileService.resolveUrl when both are present', async () => {
    const fileService = aFakeFileService();
    fileService.resolveUrl.mockResolvedValue('https://storage.example.com/logo.png');
    const service = createCompanyService({ fileService });
    const company = { ...aCompany({ id: 'c1', logoObjectId: 'obj-1' }), _count: { members: 1 } };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(company);

    const result = await service.getCompany(anActor(), 'c1');
    expect(result.logoUrl).toBe('https://storage.example.com/logo.png');
    expect(fileService.resolveUrl).toHaveBeenCalledWith('obj-1');
  });

  it('a freshly created company always has a null logoUrl (no logo can exist yet)', async () => {
    const fileService = aFakeFileService();
    const service = createCompanyService({ fileService });
    vi.mocked(repo.create).mockResolvedValue(aCompany({ id: 'c1', logoObjectId: null }));
    vi.mocked(repo.addOwner).mockResolvedValue({} as never);

    const result = await service.createCompany(anActor(), { legalName: 'Orbit Commerce', displayName: 'Orbit Commerce' });
    expect(result.logoUrl).toBeNull();
    expect(fileService.resolveUrl).not.toHaveBeenCalled();
  });
});

describe('createLogoUploadUrl', () => {
  it('throws if no fileService is configured', async () => {
    const service = createCompanyService();
    await expect(
      service.createLogoUploadUrl('c1', { filename: 'logo.png', mimeType: 'image/png', sizeBytes: 1000 }, anActor()),
    ).rejects.toThrow(/fileService/);
  });

  it('throws COMPANY_NOT_FOUND for an unknown company', async () => {
    const fileService = aFakeFileService();
    const service = createCompanyService({ fileService });
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(
      service.createLogoUploadUrl('ghost', { filename: 'logo.png', mimeType: 'image/png', sizeBytes: 1000 }, anActor()),
    ).rejects.toMatchObject({ code: 'COMPANY_NOT_FOUND' });
  });

  it('delegates to fileService.createUpload with purpose COMPANY_LOGO, entityId = companyId', async () => {
    const fileService = aFakeFileService();
    fileService.createUpload.mockResolvedValue({ objectId: 'obj-1', uploadUrl: 'https://x', expiresAt: new Date(), requiredHeaders: {} });
    const service = createCompanyService({ fileService });
    vi.mocked(repo.findById).mockResolvedValue(aCompany({ id: 'c1' }));

    await service.createLogoUploadUrl(
      'c1',
      { filename: 'logo.png', mimeType: 'image/png', sizeBytes: 1000 },
      anActor({ userId: 'admin-1' }),
    );

    expect(fileService.createUpload).toHaveBeenCalledWith({
      purpose: 'COMPANY_LOGO',
      entityId: 'c1',
      filename: 'logo.png',
      mimeType: 'image/png',
      sizeBytes: 1000,
      uploadedById: 'admin-1',
    });
  });
});

describe('completeLogoUpload', () => {
  it('throws COMPANY_NOT_FOUND for an unknown company', async () => {
    const fileService = aFakeFileService();
    const service = createCompanyService({ fileService });
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(null);

    await expect(service.completeLogoUpload('ghost', 'obj-1', anActor())).rejects.toMatchObject({
      code: 'COMPANY_NOT_FOUND',
    });
  });

  it('AC-3: passes the current logoObjectId as `supersedes`, so the old one is deleted only after the new one is READY', async () => {
    const fileService = aFakeFileService();
    fileService.completeUpload.mockResolvedValue(aCompany({ id: 'obj-1', status: 'READY' } as never));
    const service = createCompanyService({ fileService });
    const existing = { ...aCompany({ id: 'c1', logoObjectId: 'old-logo' }), _count: { members: 2 } };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(existing);
    vi.mocked(repo.update).mockResolvedValue(aCompany({ id: 'c1', logoObjectId: 'new-logo' }));

    const result = await service.completeLogoUpload('c1', 'new-logo', anActor({ userId: 'admin-1' }));

    expect(fileService.completeUpload).toHaveBeenCalledWith(
      'new-logo',
      { userId: 'admin-1' },
      { supersedes: 'old-logo', expectedPurpose: 'COMPANY_LOGO', entityId: 'c1' },
    );
    expect(repo.update).toHaveBeenCalledWith('c1', { logoObjectId: 'new-logo' });
    expect(result.memberCount).toBe(2);
  });

  it('a company with no prior logo passes supersedes: null', async () => {
    const fileService = aFakeFileService();
    fileService.completeUpload.mockResolvedValue(aCompany());
    const service = createCompanyService({ fileService });
    const existing = { ...aCompany({ id: 'c1', logoObjectId: null }), _count: { members: 1 } };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(existing);
    vi.mocked(repo.update).mockResolvedValue(aCompany({ id: 'c1', logoObjectId: 'new-logo' }));

    await service.completeLogoUpload('c1', 'new-logo', anActor());

    expect(fileService.completeUpload).toHaveBeenCalledWith('new-logo', expect.any(Object), { supersedes: null, expectedPurpose: 'COMPANY_LOGO', entityId: 'c1' });
  });
});

describe('updateCareerPage', () => {
  it('throws COMPANY_NOT_FOUND for an unknown company', async () => {
    const service = createCompanyService();
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(null);

    await expect(service.updateCareerPage(anActor(), 'ghost', { isCareerPageLive: true })).rejects.toMatchObject({
      code: 'COMPANY_NOT_FOUND',
    });
  });

  it('stores isCareerPageLive at any verificationStatus — eligibility is a separate, later check', async () => {
    const service = createCompanyService();
    const existing = { ...aCompany({ id: 'c1', }), _count: { members: 1 } };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(existing);
    vi.mocked(repo.update).mockResolvedValue(aCompany({ id: 'c1', isCareerPageLive: true }));

    await service.updateCareerPage(anActor(), 'c1', { isCareerPageLive: true });

    expect(repo.update).toHaveBeenCalledWith('c1', { isCareerPageLive: true });
  });

  it('updates only the fields provided', async () => {
    const service = createCompanyService();
    const existing = { ...aCompany({ id: 'c1' }), _count: { members: 1 } };
    vi.mocked(repo.findByIdWithActiveMemberCount).mockResolvedValue(existing);
    vi.mocked(repo.update).mockResolvedValue(aCompany({ id: 'c1', careerHeadline: 'New headline' }));

    await service.updateCareerPage(anActor(), 'c1', { careerHeadline: 'New headline' });

    expect(repo.update).toHaveBeenCalledWith('c1', { careerHeadline: 'New headline' });
  });
});
