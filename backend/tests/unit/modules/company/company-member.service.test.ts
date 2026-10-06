import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aMember, aMemberWithUser } from '../../../fixtures/members.js';

vi.mock('@/lib/prisma.js', () => ({
  prisma: {
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn('fake-tx')),
  },
}));

vi.mock('@/modules/company/company-member.repository.js', () => ({
  findManyByCompanyId: vi.fn(),
  findById: vi.fn(),
  findActiveByCompanyAndUser: vi.fn(),
  findActiveOwner: vi.fn(),
  updateRole: vi.fn(),
  softRemove: vi.fn(),
  demoteCurrentOwner: vi.fn(),
  promoteToOwner: vi.fn(),
  upsertActiveMembership: vi.fn(),
}));

const repo = await import('@/modules/company/company-member.repository.js');
const { createCompanyMemberService, activateMembership, hasActiveMembership } = await import(
  '@/modules/company/company-member.service.js'
);

function anActor(overrides: Partial<{ userId: string }> = {}) {
  return { userId: 'owner-1', platformRole: 'COMPANY_USER', memberships: [], ...overrides } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('listMembers', () => {
  it('delegates to the repository', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findManyByCompanyId).mockResolvedValue([aMemberWithUser()]);

    const result = await service.listMembers('c1', { status: 'ACTIVE' });
    expect(result).toHaveLength(1);
    expect(repo.findManyByCompanyId).toHaveBeenCalledWith({ companyId: 'c1', status: 'ACTIVE' });
  });
});

describe('updateMemberRole', () => {
  it('throws MEMBER_NOT_FOUND for an unknown member', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(service.updateMemberRole('c1', 'ghost', 'ADMIN')).rejects.toMatchObject({
      code: 'MEMBER_NOT_FOUND',
    });
  });

  it('throws MEMBER_NOT_FOUND when the member belongs to a different company', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findById).mockResolvedValue(aMemberWithUser({ companyId: 'other-company' }));

    await expect(service.updateMemberRole('c1', 'm1', 'ADMIN')).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
  });

  it('AC-4: 403 CANNOT_GRANT_OWNER when granting OWNER', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findById).mockResolvedValue(aMemberWithUser({ companyId: 'c1', role: 'ADMIN' }));

    await expect(service.updateMemberRole('c1', 'm1', 'OWNER')).rejects.toMatchObject({ code: 'CANNOT_GRANT_OWNER' });
    expect(repo.updateRole).not.toHaveBeenCalled();
  });

  it('AC-2: 409 LAST_OWNER_CANNOT_BE_REMOVED when demoting the current owner', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findById).mockResolvedValue(aMemberWithUser({ companyId: 'c1', role: 'OWNER' }));

    await expect(service.updateMemberRole('c1', 'm1', 'ADMIN')).rejects.toMatchObject({
      code: 'LAST_OWNER_CANNOT_BE_REMOVED',
    });
    expect(repo.updateRole).not.toHaveBeenCalled();
  });

  it('updates the role for an ordinary member/role pair', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findById).mockResolvedValue(aMemberWithUser({ companyId: 'c1', role: 'VIEWER' }));
    vi.mocked(repo.updateRole).mockResolvedValue(aMemberWithUser({ role: 'RECRUITER' }));

    const result = await service.updateMemberRole('c1', 'm1', 'RECRUITER');
    expect(repo.updateRole).toHaveBeenCalledWith('m1', 'RECRUITER');
    expect(result.role).toBe('RECRUITER');
  });
});

describe('removeMember', () => {
  it('throws MEMBER_NOT_FOUND for an unknown member', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(service.removeMember('c1', 'ghost')).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
  });

  it('AC-1: 409 LAST_OWNER_CANNOT_BE_REMOVED when removing the owner', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findById).mockResolvedValue(aMemberWithUser({ companyId: 'c1', role: 'OWNER' }));

    await expect(service.removeMember('c1', 'm1')).rejects.toMatchObject({ code: 'LAST_OWNER_CANNOT_BE_REMOVED' });
    expect(repo.softRemove).not.toHaveBeenCalled();
  });

  it('soft-deletes an ordinary member', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findById).mockResolvedValue(aMemberWithUser({ companyId: 'c1', role: 'RECRUITER' }));
    vi.mocked(repo.softRemove).mockResolvedValue(aMember());

    await service.removeMember('c1', 'm1');
    expect(repo.softRemove).toHaveBeenCalledWith('m1');
  });
});

describe('transferOwnership', () => {
  it('VR-83: 422 VALIDATION_FAILED when transferring to oneself', async () => {
    const service = createCompanyMemberService();
    await expect(service.transferOwnership(anActor({ userId: 'u1' }), 'c1', 'u1')).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
    expect(repo.findActiveByCompanyAndUser).not.toHaveBeenCalled();
  });

  it('VR-83: 404 MEMBER_NOT_FOUND when the target is not an active member', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findActiveByCompanyAndUser).mockResolvedValue(null);

    await expect(service.transferOwnership(anActor(), 'c1', 'u2')).rejects.toMatchObject({
      code: 'MEMBER_NOT_FOUND',
    });
  });

  it('409 CONCURRENT_MODIFICATION when there is no current active owner (defensive)', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findActiveByCompanyAndUser).mockResolvedValue(aMember({ id: 'm2', userId: 'u2' }));
    vi.mocked(repo.findActiveOwner).mockResolvedValue(null);

    await expect(service.transferOwnership(anActor(), 'c1', 'u2')).rejects.toMatchObject({
      code: 'CONCURRENT_MODIFICATION',
    });
    expect(repo.demoteCurrentOwner).not.toHaveBeenCalled();
  });

  it('AC-3 (race): 409 CONCURRENT_MODIFICATION when the conditional demote affects zero rows', async () => {
    const service = createCompanyMemberService();
    vi.mocked(repo.findActiveByCompanyAndUser).mockResolvedValue(aMember({ id: 'm2', userId: 'u2' }));
    vi.mocked(repo.findActiveOwner).mockResolvedValue(aMember({ id: 'm1', userId: 'owner-1', role: 'OWNER' }));
    vi.mocked(repo.demoteCurrentOwner).mockResolvedValue({ count: 0 });

    await expect(service.transferOwnership(anActor(), 'c1', 'u2')).rejects.toMatchObject({
      code: 'CONCURRENT_MODIFICATION',
    });
    expect(repo.promoteToOwner).not.toHaveBeenCalled();
  });

  it('AC-3: one transaction — demotes the current owner, then promotes the target', async () => {
    const service = createCompanyMemberService();
    const target = aMember({ id: 'm2', userId: 'u2' });
    const currentOwner = aMember({ id: 'm1', userId: 'owner-1', role: 'OWNER' });
    vi.mocked(repo.findActiveByCompanyAndUser).mockResolvedValue(target);
    vi.mocked(repo.findActiveOwner).mockResolvedValue(currentOwner);
    vi.mocked(repo.demoteCurrentOwner).mockResolvedValue({ count: 1 });
    vi.mocked(repo.promoteToOwner).mockResolvedValue(aMemberWithUser({ id: 'm2', role: 'OWNER' }));
    vi.mocked(repo.findById).mockResolvedValue(aMemberWithUser({ id: 'm1', role: 'ADMIN' }));

    const result = await service.transferOwnership(anActor({ userId: 'owner-1' }), 'c1', 'u2');

    expect(repo.demoteCurrentOwner).toHaveBeenCalledWith('c1', 'fake-tx');
    expect(repo.promoteToOwner).toHaveBeenCalledWith('m2', 'fake-tx');
    expect(result.newOwner.role).toBe('OWNER');
    expect(result.previousOwner.role).toBe('ADMIN');
  });
});

describe('activateMembership', () => {
  it('returns alreadyActive: true without upserting when an active row exists', async () => {
    vi.mocked(repo.findActiveByCompanyAndUser).mockResolvedValue(aMember({ id: 'm1' }));
    vi.mocked(repo.findById).mockResolvedValue(aMemberWithUser({ id: 'm1' }));

    const result = await activateMembership({ companyId: 'c1', userId: 'u1', role: 'RECRUITER' }, 'fake-tx' as never);

    expect(result.alreadyActive).toBe(true);
    expect(repo.upsertActiveMembership).not.toHaveBeenCalled();
  });

  it('reactivates/creates via upsert when no active row exists', async () => {
    vi.mocked(repo.findActiveByCompanyAndUser).mockResolvedValue(null);
    vi.mocked(repo.upsertActiveMembership).mockResolvedValue(aMemberWithUser({ id: 'm1' }));

    const result = await activateMembership({ companyId: 'c1', userId: 'u1', role: 'RECRUITER' }, 'fake-tx' as never);

    expect(result.alreadyActive).toBe(false);
    expect(repo.upsertActiveMembership).toHaveBeenCalledWith(
      { companyId: 'c1', userId: 'u1', role: 'RECRUITER' },
      'fake-tx',
    );
  });
});

describe('hasActiveMembership', () => {
  it('true when an active membership exists', async () => {
    vi.mocked(repo.findActiveByCompanyAndUser).mockResolvedValue(aMember());
    await expect(hasActiveMembership('c1', 'u1')).resolves.toBe(true);
  });

  it('false when none exists', async () => {
    vi.mocked(repo.findActiveByCompanyAndUser).mockResolvedValue(null);
    await expect(hasActiveMembership('c1', 'u1')).resolves.toBe(false);
  });
});
