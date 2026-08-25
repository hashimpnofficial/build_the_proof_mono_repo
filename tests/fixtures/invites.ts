import type { CompanyInvite } from '@prisma/client';
import type { InviteWithInviter } from '@/modules/company/company-invite.repository.js';

export function anInvite(overrides: Partial<CompanyInvite> = {}): CompanyInvite {
  return {
    id: 'invite-1',
    companyId: 'company-1',
    email: 'arjun@example.com',
    role: 'RECRUITER',
    tokenHash: 'a'.repeat(64),
    status: 'PENDING',
    invitedById: 'user-1',
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    createdAt: new Date('2026-08-06T10:30:00.000Z'),
    acceptedAt: null,
    revokedAt: null,
    ...overrides,
  };
}

export function anInviteWithInviter(overrides: Partial<InviteWithInviter> = {}): InviteWithInviter {
  const { invitedBy, ...inviteOverrides } = overrides;
  return {
    ...anInvite(inviteOverrides),
    invitedBy: { id: 'user-1', displayName: 'Ravi Kulkarni', ...invitedBy },
  };
}
