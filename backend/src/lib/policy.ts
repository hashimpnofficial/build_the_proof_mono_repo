import type { CompanyRole } from '@prisma/client';
import type { Actor } from '@/types/actor.js';

// Ranked low → high. A check for a minimum role passes for anything above it.
// HIRING_MANAGER deliberately ranks below RECRUITER here — its resource-scoped
// power (own opportunities only) is handled explicitly by module policies, not
// by this linear order.
export const COMPANY_ROLE_RANK: Record<CompanyRole, number> = {
  VIEWER: 0,
  HIRING_MANAGER: 1,
  RECRUITER: 2,
  ADMIN: 3,
  OWNER: 4,
};

export function hasCompanyRole(actor: Actor, companyId: string, min: CompanyRole): boolean {
  if (actor.platformRole === 'ADMIN') return true;
  const membership = actor.memberships.find((m) => m.companyId === companyId);
  return membership !== undefined && COMPANY_ROLE_RANK[membership.role] >= COMPANY_ROLE_RANK[min];
}
