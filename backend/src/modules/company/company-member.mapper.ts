import type { CompanyRole, MemberStatus } from '@prisma/client';
import type { MemberWithUser } from './company-member.repository.js';

export interface MemberDto {
  id: string;
  role: CompanyRole;
  status: MemberStatus;
  joinedAt: Date;
  user: { id: string; displayName: string; email: string };
}

export function toMemberDto(member: MemberWithUser): MemberDto {
  return {
    id: member.id,
    role: member.role,
    status: member.status,
    joinedAt: member.joinedAt,
    user: { id: member.user.id, displayName: member.user.displayName, email: member.user.email },
  };
}
