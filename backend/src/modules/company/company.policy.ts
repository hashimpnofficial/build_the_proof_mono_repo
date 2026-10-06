import type { Company } from '@prisma/client';
import { ForbiddenError } from '@/lib/errors.js';
import { hasCompanyRole } from '@/lib/policy.js';
import type { Actor } from '@/types/actor.js';

// Re-exported so 110-123 have one place to import every company-authorization
// predicate from, per this ticket's stated file contract — the rank check
// itself lives in lib/policy.ts since middleware/authorize.ts needs it too.
export { hasCompanyRole };

// Named once and reused wherever the eligibility question comes up — the
// public career-page read endpoint and 105's verification-approval side
// effect both need the identical check (docs/api/company.md §2, §7).
export function isCareerPageEligible(
  company: Pick<Company, 'verificationStatus' | 'isSuspended' | 'isCareerPageLive'>,
): boolean {
  return company.verificationStatus === 'VERIFIED' && !company.isSuspended && company.isCareerPageLive;
}

// Narrower than isCareerPageEligible — the public job board doesn't gate on
// isCareerPageLive (api/opportunities.md §3: "status=PUBLISHED, company
// VERIFIED and not suspended", no career-page-live condition).
export function isOpportunityVisible(company: Pick<Company, 'verificationStatus' | 'isSuspended'>): boolean {
  return company.verificationStatus === 'VERIFIED' && !company.isSuspended;
}

// ADMIN company-role floor — settings, branding, offices, team, verification
// submission (architecture/authorization.md §5).
export function canManageCompany(actor: Actor, companyId: string): boolean {
  return hasCompanyRole(actor, companyId, 'ADMIN');
}

// Structural, not the Prisma model (which doesn't exist until ticket 110) —
// only the two fields these predicates actually need.
export interface OpportunityLike {
  companyId: string;
  hiringManagerId: string | null;
}

export interface ApplicationLike {
  opportunity: OpportunityLike;
}

// RECRUITER floor, OR (HIRING_MANAGER rank AND named on this specific
// opportunity) — deliberately an explicit OR, not folded into the linear rank
// (architecture/authorization.md §1, §5). A HIRING_MANAGER demoted to VIEWER
// but still stale-referenced as hiringManagerId does NOT regain power: the
// second branch re-checks their CURRENT rank, not just the FK match.
export function canManageOpportunity(actor: Actor, opportunity: OpportunityLike): boolean {
  if (hasCompanyRole(actor, opportunity.companyId, 'RECRUITER')) return true;
  return opportunity.hiringManagerId === actor.userId && hasCompanyRole(actor, opportunity.companyId, 'HIRING_MANAGER');
}

export function assertCanManageOpportunity(actor: Actor, opportunity: OpportunityLike): void {
  if (!canManageOpportunity(actor, opportunity)) throw new ForbiddenError('OPPORTUNITY_FORBIDDEN');
}

// Same shape as canManageOpportunity, via the application's opportunity — an
// application carries no companyId/hiringManagerId of its own.
export function canActOnApplication(actor: Actor, application: ApplicationLike): boolean {
  return canManageOpportunity(actor, application.opportunity);
}

export function assertCanActOnApplication(actor: Actor, application: ApplicationLike): void {
  if (!canActOnApplication(actor, application)) throw new ForbiddenError('APPLICATION_FORBIDDEN');
}
