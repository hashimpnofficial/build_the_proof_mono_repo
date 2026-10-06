import type { CompanyMember } from '@prisma/client';
import type { MemberWithUser } from '@/modules/company/company-member.repository.js';

export function aMember(overrides: Partial<CompanyMember> = {}): CompanyMember {
  return {
    id: 'member-1',
    companyId: 'company-1',
    userId: 'user-1',
    role: 'RECRUITER',
    status: 'ACTIVE',
    joinedAt: new Date('2026-07-01T08:00:00.000Z'),
    removedAt: null,
    ...overrides,
  };
}

export function aMemberWithUser(overrides: Partial<MemberWithUser> = {}): MemberWithUser {
  const { user, ...memberOverrides } = overrides;
  return {
    ...aMember(memberOverrides),
    user: { id: 'user-1', displayName: 'Sana Qureshi', email: 'sana@example.com', ...user },
  };
}
