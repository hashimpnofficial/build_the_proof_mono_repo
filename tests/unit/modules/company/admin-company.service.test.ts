import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aCompany } from '../../../fixtures/companies.js';
import type { CompanyWithAdminRelations } from '@/modules/company/admin-company.repository.js';

vi.mock('@/modules/company/admin-company.repository.js', () => ({
  findManyForAdmin: vi.fn(),
}));

const repo = await import('@/modules/company/admin-company.repository.js');
const { createAdminCompanyService } = await import('@/modules/company/admin-company.service.js');
const { encodeCursor } = await import('@/lib/cursor.js');

function aRow(overrides: Partial<CompanyWithAdminRelations> = {}): CompanyWithAdminRelations {
  return {
    ...aCompany(),
    _count: { members: 1 },
    members: [{ user: { id: 'u1', displayName: 'Ravi Kulkarni', email: 'ravi@example.com' } }],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('listCompanies', () => {
  it('with no deps configured, every company reads 0 for opportunities/applications', async () => {
    const service = createAdminCompanyService();
    vi.mocked(repo.findManyForAdmin).mockResolvedValue([aRow({ id: 'c1' })]);

    const page = await service.listCompanies({ sort: 'createdAt', order: 'desc', limit: 20 });

    expect(page.items[0]!.counts).toEqual({ members: 1, opportunities: 0, publishedOpportunities: 0, applications: 0 });
  });

  it('AC-5: fetches limit+1 and reports hasMore/nextCursor when an extra row is returned', async () => {
    const service = createAdminCompanyService();
    const rows = [aRow({ id: 'c1' }), aRow({ id: 'c2' }), aRow({ id: 'c3' })];
    vi.mocked(repo.findManyForAdmin).mockResolvedValue(rows);

    const page = await service.listCompanies({ sort: 'createdAt', order: 'desc', limit: 2 });

    const [callArgs] = vi.mocked(repo.findManyForAdmin).mock.calls[0]!;
    expect(callArgs.limit).toBe(3);
    expect(page.items).toHaveLength(2);
    expect(page.hasMore).toBe(true);
    expect(typeof page.nextCursor).toBe('string');
  });

  it('no extra row: hasMore is false and nextCursor is null', async () => {
    const service = createAdminCompanyService();
    vi.mocked(repo.findManyForAdmin).mockResolvedValue([aRow({ id: 'c1' })]);

    const page = await service.listCompanies({ sort: 'createdAt', order: 'desc', limit: 20 });
    expect(page.hasMore).toBe(false);
    expect(page.nextCursor).toBeNull();
  });

  it('decodes an incoming cursor and passes it through to the repository', async () => {
    const service = createAdminCompanyService();
    vi.mocked(repo.findManyForAdmin).mockResolvedValue([]);
    const cursor = encodeCursor({ sortValue: '2026-08-01T00:00:00.000Z', id: 'c0' });

    await service.listCompanies({ sort: 'createdAt', order: 'desc', limit: 20, cursor });

    const [callArgs] = vi.mocked(repo.findManyForAdmin).mock.calls[0]!;
    expect(callArgs.cursor).toEqual({ sortValue: '2026-08-01T00:00:00.000Z', id: 'c0' });
  });

  it('injected countOpportunities/countApplications populate the counts per company', async () => {
    const countOpportunities = vi.fn().mockResolvedValue(new Map([['c1', { total: 3, published: 2 }]]));
    const countApplications = vi.fn().mockResolvedValue(new Map([['c1', 41]]));
    const service = createAdminCompanyService({ countOpportunities, countApplications });
    vi.mocked(repo.findManyForAdmin).mockResolvedValue([aRow({ id: 'c1' })]);

    const page = await service.listCompanies({ sort: 'createdAt', order: 'desc', limit: 20 });

    expect(page.items[0]!.counts).toEqual({ members: 1, opportunities: 3, publishedOpportunities: 2, applications: 41 });
    expect(countOpportunities).toHaveBeenCalledWith(['c1']);
    expect(countApplications).toHaveBeenCalledWith(['c1']);
  });

  it('a company missing from the injected count maps reads 0, not undefined', async () => {
    const countOpportunities = vi.fn().mockResolvedValue(new Map());
    const service = createAdminCompanyService({ countOpportunities });
    vi.mocked(repo.findManyForAdmin).mockResolvedValue([aRow({ id: 'c1' })]);

    const page = await service.listCompanies({ sort: 'createdAt', order: 'desc', limit: 20 });
    expect(page.items[0]!.counts.opportunities).toBe(0);
  });

  it('AC-1: passes filters through to the repository unchanged', async () => {
    const service = createAdminCompanyService();
    vi.mocked(repo.findManyForAdmin).mockResolvedValue([]);

    await service.listCompanies({
      verificationStatus: ['PENDING'],
      isSuspended: false,
      industry: 'RETAIL',
      q: 'orbit',
      sort: 'displayName',
      order: 'asc',
      limit: 20,
    });

    expect(repo.findManyForAdmin).toHaveBeenCalledWith(
      expect.objectContaining({
        verificationStatus: ['PENDING'],
        isSuspended: false,
        industry: 'RETAIL',
        q: 'orbit',
        sort: 'displayName',
        order: 'asc',
      }),
    );
  });
});
