import { beforeEach, describe, expect, it, vi } from 'vitest';
import { anInvite, anInviteWithInviter } from '../../../fixtures/invites.js';
import { aCompany } from '../../../fixtures/companies.js';
import { aMemberWithUser } from '../../../fixtures/members.js';

vi.mock('@/lib/prisma.js', () => ({
  prisma: {
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn('fake-tx')),
  },
}));

vi.mock('@/modules/company/company-invite.repository.js', () => ({
  create: vi.fn(),
  findByTokenHash: vi.fn(),
  findById: vi.fn(),
  findManyByCompanyId: vi.fn(),
  markAccepted: vi.fn(),
  markRevoked: vi.fn(),
}));

vi.mock('@/lib/users.js', () => ({
  findUserIdByEmail: vi.fn(),
  findUserEmailById: vi.fn(),
  promoteBuilderToCompanyUser: vi.fn(),
}));

vi.mock('@/modules/company/company-member.service.js', () => ({
  activateMembership: vi.fn(),
  hasActiveMembership: vi.fn(),
}));

vi.mock('@/modules/company/company.service.js', () => ({
  findCompanyById: vi.fn(),
}));

const repo = await import('@/modules/company/company-invite.repository.js');
const users = await import('@/lib/users.js');
const memberService = await import('@/modules/company/company-member.service.js');
const companyService = await import('@/modules/company/company.service.js');
const { createCompanyInviteService } = await import('@/modules/company/company-invite.service.js');

function anActor(overrides: Partial<{ userId: string }> = {}) {
  return { userId: 'admin-1', platformRole: 'COMPANY_USER', memberships: [], ...overrides } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(users.findUserIdByEmail).mockResolvedValue(null);
});

describe('createInvite', () => {
  it('AC-11: 403 CANNOT_GRANT_OWNER for role OWNER, before touching anything else', async () => {
    const service = createCompanyInviteService();
    await expect(service.createInvite('c1', anActor(), { email: 'x@example.com', role: 'OWNER' })).rejects.toMatchObject(
      { code: 'CANNOT_GRANT_OWNER' },
    );
    expect(users.findUserIdByEmail).not.toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('AC-8: 409 MEMBER_ALREADY_EXISTS when the email belongs to an active member', async () => {
    const service = createCompanyInviteService();
    vi.mocked(users.findUserIdByEmail).mockResolvedValue('existing-user');
    vi.mocked(memberService.hasActiveMembership).mockResolvedValue(true);

    await expect(
      service.createInvite('c1', anActor(), { email: 'sana@example.com', role: 'RECRUITER' }),
    ).rejects.toMatchObject({ code: 'MEMBER_ALREADY_EXISTS' });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('no MEMBER_ALREADY_EXISTS check is even attempted when no user exists for the email', async () => {
    const service = createCompanyInviteService();
    vi.mocked(users.findUserIdByEmail).mockResolvedValue(null);
    vi.mocked(repo.create).mockResolvedValue(anInviteWithInviter());

    await service.createInvite('c1', anActor(), { email: 'nobody@example.com', role: 'RECRUITER' });
    expect(memberService.hasActiveMembership).not.toHaveBeenCalled();
  });

  it('AC-9: 409 INVITE_ALREADY_PENDING on the partial-index P2002', async () => {
    const service = createCompanyInviteService();
    const { Prisma } = await import('@prisma/client');
    const conflict = new Prisma.PrismaClientKnownRequestError('unique violation', {
      code: 'P2002',
      clientVersion: '5.22.0',
      meta: { target: ['companyId', 'lower(email)'] },
    });
    vi.mocked(repo.create).mockRejectedValue(conflict);

    await expect(
      service.createInvite('c1', anActor(), { email: 'sana@example.com', role: 'RECRUITER' }),
    ).rejects.toMatchObject({ code: 'INVITE_ALREADY_PENDING' });
  });

  it('creates the invite and emails the invite token when an inviteEmailSender is configured', async () => {
    const inviteEmailSender = { sendInvite: vi.fn().mockResolvedValue(undefined) };
    const service = createCompanyInviteService({ inviteEmailSender });
    vi.mocked(repo.create).mockResolvedValue(anInviteWithInviter({ email: 'arjun@example.com', role: 'RECRUITER' }));
    vi.mocked(companyService.findCompanyById).mockResolvedValue(aCompany({ displayName: 'Orbit Commerce' }));

    const invite = await service.createInvite('c1', anActor(), { email: 'arjun@example.com', role: 'RECRUITER' });

    expect(invite.email).toBe('arjun@example.com');
    expect(inviteEmailSender.sendInvite).toHaveBeenCalledTimes(1);
    const [emailArgs] = inviteEmailSender.sendInvite.mock.calls[0]!;
    expect(emailArgs.to).toBe('arjun@example.com');
    expect(emailArgs.companyDisplayName).toBe('Orbit Commerce');
    expect(typeof emailArgs.inviteToken).toBe('string');
  });

  it('creates the invite without emailing anything when no inviteEmailSender is configured', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.create).mockResolvedValue(anInviteWithInviter());

    await service.createInvite('c1', anActor(), { email: 'arjun@example.com', role: 'RECRUITER' });
    expect(companyService.findCompanyById).not.toHaveBeenCalled();
  });

  it('stores only the token hash, never the plaintext', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.create).mockResolvedValue(anInviteWithInviter());

    await service.createInvite('c1', anActor(), { email: 'arjun@example.com', role: 'RECRUITER' });

    const [createArgs] = vi.mocked(repo.create).mock.calls[0]!;
    expect(createArgs.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('listInvites', () => {
  it('delegates to the repository', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findManyByCompanyId).mockResolvedValue([anInviteWithInviter()]);
    const result = await service.listInvites('c1');
    expect(result).toHaveLength(1);
  });
});

describe('revokeInvite', () => {
  it('throws INVITE_NOT_FOUND for an unknown invite', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findById).mockResolvedValue(null);
    await expect(service.revokeInvite('c1', 'ghost')).rejects.toMatchObject({ code: 'INVITE_NOT_FOUND' });
  });

  it('throws INVITE_NOT_FOUND when the invite belongs to a different company', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findById).mockResolvedValue(anInviteWithInviter({ companyId: 'other-company' }));
    await expect(service.revokeInvite('c1', 'i1')).rejects.toMatchObject({ code: 'INVITE_NOT_FOUND' });
  });

  it('revokes a pending invite', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findById).mockResolvedValue(anInviteWithInviter({ companyId: 'c1' }));
    vi.mocked(repo.markRevoked).mockResolvedValue({ count: 1 });

    await service.revokeInvite('c1', 'i1');
    expect(repo.markRevoked).toHaveBeenCalledWith('i1');
  });
});

describe('previewInvite', () => {
  it('throws INVITE_NOT_FOUND for an unknown token', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(null);
    await expect(service.previewInvite('nope')).rejects.toMatchObject({ code: 'INVITE_NOT_FOUND' });
  });

  it('AC-6: 410 INVITE_ALREADY_ACCEPTED for an already-accepted invite', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(anInvite({ status: 'ACCEPTED' }));
    await expect(service.previewInvite('x')).rejects.toMatchObject({ code: 'INVITE_ALREADY_ACCEPTED' });
  });

  it('AC-5: 410 INVITE_EXPIRED for a pending invite past its expiresAt', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(
      anInvite({ status: 'PENDING', expiresAt: new Date(Date.now() - 1000) }),
    );
    await expect(service.previewInvite('x')).rejects.toMatchObject({ code: 'INVITE_EXPIRED' });
  });

  it('410 INVITE_EXPIRED for a revoked invite', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(anInvite({ status: 'REVOKED' }));
    await expect(service.previewInvite('x')).rejects.toMatchObject({ code: 'INVITE_EXPIRED' });
  });

  it('requiresRegistration is true when no account exists for the invited email', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(anInvite({ email: 'ghost@example.com' }));
    vi.mocked(companyService.findCompanyById).mockResolvedValue(aCompany());
    vi.mocked(users.findUserIdByEmail).mockResolvedValue(null);

    const preview = await service.previewInvite('x');
    expect(preview.requiresRegistration).toBe(true);
  });

  it('requiresRegistration is false when an account already exists for the invited email', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(anInvite({ email: 'sana@example.com' }));
    vi.mocked(companyService.findCompanyById).mockResolvedValue(aCompany());
    vi.mocked(users.findUserIdByEmail).mockResolvedValue('existing-user');

    const preview = await service.previewInvite('x');
    expect(preview.requiresRegistration).toBe(false);
  });

  it('never includes a company id or member list', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(anInvite());
    vi.mocked(companyService.findCompanyById).mockResolvedValue(aCompany({ displayName: 'Orbit', slug: 'orbit' }));

    const preview = await service.previewInvite('x');
    expect(JSON.stringify(preview)).not.toContain('"id"');
    expect(preview.company).toEqual({ displayName: 'Orbit', slug: 'orbit', logoUrl: null });
  });
});

describe('acceptInvite', () => {
  it('throws INVITE_NOT_FOUND for an unknown token', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(null);
    await expect(service.acceptInvite(anActor(), 'x')).rejects.toMatchObject({ code: 'INVITE_NOT_FOUND' });
  });

  it('AC-5: 410 INVITE_EXPIRED for an 8-day-old invitation', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(
      anInvite({ expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000) }),
    );
    await expect(service.acceptInvite(anActor(), 'x')).rejects.toMatchObject({ code: 'INVITE_EXPIRED' });
  });

  it('AC-6: 410 INVITE_ALREADY_ACCEPTED for a replayed accept', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(anInvite({ status: 'ACCEPTED' }));
    await expect(service.acceptInvite(anActor(), 'x')).rejects.toMatchObject({ code: 'INVITE_ALREADY_ACCEPTED' });
  });

  it('AC-7: 403 INVITE_EMAIL_MISMATCH when the authenticated email differs from the invited email', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(anInvite({ email: 'arjun@example.com' }));
    vi.mocked(users.findUserEmailById).mockResolvedValue('someone-else@example.com');

    await expect(service.acceptInvite(anActor(), 'x')).rejects.toMatchObject({ code: 'INVITE_EMAIL_MISMATCH' });
  });

  it('a concurrent/replayed accept caught only at consumption time is 410 INVITE_ALREADY_ACCEPTED', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(anInvite({ email: 'arjun@example.com' }));
    vi.mocked(users.findUserEmailById).mockResolvedValue('arjun@example.com');
    vi.mocked(repo.markAccepted).mockResolvedValue({ count: 0 });

    await expect(service.acceptInvite(anActor(), 'x')).rejects.toMatchObject({ code: 'INVITE_ALREADY_ACCEPTED' });
    expect(memberService.activateMembership).not.toHaveBeenCalled();
  });

  it('409 MEMBER_ALREADY_EXISTS when joined by another route meanwhile', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(anInvite({ email: 'arjun@example.com', companyId: 'c1', role: 'RECRUITER' }));
    vi.mocked(users.findUserEmailById).mockResolvedValue('arjun@example.com');
    vi.mocked(repo.markAccepted).mockResolvedValue({ count: 1 });
    vi.mocked(memberService.activateMembership).mockResolvedValue({ member: aMemberWithUser(), alreadyActive: true });

    await expect(service.acceptInvite(anActor(), 'x')).rejects.toMatchObject({ code: 'MEMBER_ALREADY_EXISTS' });
    expect(users.promoteBuilderToCompanyUser).not.toHaveBeenCalled();
  });

  it('one transaction: consumes the token, creates the member, and promotes BUILDER -> COMPANY_USER', async () => {
    const service = createCompanyInviteService();
    vi.mocked(repo.findByTokenHash).mockResolvedValue(
      anInvite({ id: 'i1', email: 'arjun@example.com', companyId: 'c1', role: 'RECRUITER' }),
    );
    vi.mocked(users.findUserEmailById).mockResolvedValue('arjun@example.com');
    vi.mocked(repo.markAccepted).mockResolvedValue({ count: 1 });
    vi.mocked(memberService.activateMembership).mockResolvedValue({
      member: aMemberWithUser({ role: 'RECRUITER' }),
      alreadyActive: false,
    });

    const member = await service.acceptInvite(anActor({ userId: 'u1' }), 'x');

    expect(repo.markAccepted).toHaveBeenCalledWith('i1', 'fake-tx');
    expect(memberService.activateMembership).toHaveBeenCalledWith(
      { companyId: 'c1', userId: 'u1', role: 'RECRUITER' },
      'fake-tx',
    );
    expect(users.promoteBuilderToCompanyUser).toHaveBeenCalledWith('u1', 'fake-tx');
    expect(member.role).toBe('RECRUITER');
  });
});
