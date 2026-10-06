import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aPublicOpportunity } from '../../../fixtures/public-opportunities.js';

vi.mock('@/modules/opportunity/opportunity.repository.js', () => ({
  findManyPublic: vi.fn(),
  findPublicBySlug: vi.fn(),
}));

const repo = await import('@/modules/opportunity/opportunity.repository.js');
const { createOpportunityPublicService } = await import('@/modules/opportunity/opportunity-public.service.js');

const anActor = { userId: 'user-1', platformRole: 'BUILDER' as const, memberships: [] };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('listPublicOpportunities', () => {
  it('requests limit+1 and reports hasMore:false when exactly limit rows return', async () => {
    const service = createOpportunityPublicService();
    vi.mocked(repo.findManyPublic).mockResolvedValue([aPublicOpportunity()]);

    const page = await service.listPublicOpportunities({ sort: 'publishedAt', limit: 1 });

    expect(repo.findManyPublic).toHaveBeenCalledWith(expect.objectContaining({ limit: 2 }));
    expect(page.hasMore).toBe(false);
    expect(page.nextCursor).toBeNull();
  });

  it('reports hasMore:true and a cursor when limit+1 rows return', async () => {
    const service = createOpportunityPublicService();
    vi.mocked(repo.findManyPublic).mockResolvedValue([
      aPublicOpportunity({ id: 'o1' }),
      aPublicOpportunity({ id: 'o2' }),
    ]);

    const page = await service.listPublicOpportunities({ sort: 'publishedAt', limit: 1 });

    expect(page.hasMore).toBe(true);
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).not.toBeNull();
  });

  it('resolves each row logoUrl via the injected fileService', async () => {
    const resolveUrl = vi.fn().mockResolvedValue('https://cdn.example.com/logo.png');
    const service = createOpportunityPublicService({ fileService: { resolveUrl } });
    vi.mocked(repo.findManyPublic).mockResolvedValue([
      aPublicOpportunity({ company: { slug: 'orbit-commerce', displayName: 'Orbit', logoObjectId: 'obj-1', verificationStatus: 'VERIFIED', isSuspended: false } }),
    ]);

    const page = await service.listPublicOpportunities({ sort: 'publishedAt', limit: 20 });

    expect(resolveUrl).toHaveBeenCalledWith('obj-1');
    expect(page.items[0]!.company.logoUrl).toBe('https://cdn.example.com/logo.png');
  });

  it('logoUrl is null without a fileService, even if logoObjectId is set', async () => {
    const service = createOpportunityPublicService();
    vi.mocked(repo.findManyPublic).mockResolvedValue([
      aPublicOpportunity({ company: { slug: 'orbit-commerce', displayName: 'Orbit', logoObjectId: 'obj-1', verificationStatus: 'VERIFIED', isSuspended: false } }),
    ]);

    const page = await service.listPublicOpportunities({ sort: 'publishedAt', limit: 20 });
    expect(page.items[0]!.company.logoUrl).toBeNull();
  });
});

describe('getPublicOpportunity', () => {
  it('OPPORTUNITY_NOT_FOUND when the repository finds nothing', async () => {
    const service = createOpportunityPublicService();
    vi.mocked(repo.findPublicBySlug).mockResolvedValue(null);

    await expect(service.getPublicOpportunity('orbit-commerce', 'ghost', null)).rejects.toMatchObject({
      code: 'OPPORTUNITY_NOT_FOUND',
    });
  });

  it('viewer is null without an injected getViewerContext, even for an authenticated actor', async () => {
    const service = createOpportunityPublicService();
    vi.mocked(repo.findPublicBySlug).mockResolvedValue(aPublicOpportunity());

    const result = await service.getPublicOpportunity('orbit-commerce', 'backend-engineer', anActor);
    expect(result.viewer).toBeNull();
  });

  it('uses the injected getViewerContext, passing the opportunity id and actor through', async () => {
    const getViewerContext = vi.fn().mockResolvedValue({ hasApplied: true, applicationId: 'a1', applicationStage: 'APPLIED' });
    const service = createOpportunityPublicService({ getViewerContext });
    vi.mocked(repo.findPublicBySlug).mockResolvedValue(aPublicOpportunity({ id: 'opportunity-9' }));

    const result = await service.getPublicOpportunity('orbit-commerce', 'backend-engineer', anActor);

    expect(getViewerContext).toHaveBeenCalledWith('opportunity-9', anActor);
    expect(result.viewer).toEqual({ hasApplied: true, applicationId: 'a1', applicationStage: 'APPLIED' });
  });
});
