import { describe, expect, it } from 'vitest';
import type { CompanyRole } from '@prisma/client';
import type { Actor } from '@/types/actor.js';
import {
  assertCanActOnApplication,
  assertCanManageOpportunity,
  canActOnApplication,
  canManageCompany,
  canManageOpportunity,
  isCareerPageEligible,
  type OpportunityLike,
} from '@/modules/company/company.policy.js';

const COMPANY_ID = 'c1';
const ACTOR_ID = 'u1';

function actorWith(
  role: CompanyRole | null,
  overrides: Partial<{ userId: string; platformRole: Actor['platformRole']; companyId: string }> = {},
): Actor {
  const companyId = overrides.companyId ?? COMPANY_ID;
  return {
    userId: overrides.userId ?? ACTOR_ID,
    platformRole: overrides.platformRole ?? 'COMPANY_USER',
    memberships: role ? [{ companyId, role }] : [],
  };
}

function oppWith(isNamedHiringManager: boolean, overrides: Partial<OpportunityLike> = {}): OpportunityLike {
  return {
    companyId: COMPANY_ID,
    hiringManagerId: isNamedHiringManager ? ACTOR_ID : 'someone-else',
    ...overrides,
  };
}

describe('isCareerPageEligible', () => {
  it.each([[false,true,true],[true,true,false],[false,false,false]])('suspended=%s live=%s visible=%s', (isSuspended,isCareerPageLive,expected) => {
    expect(isCareerPageEligible({isSuspended,isCareerPageLive})).toBe(expected);
  });
});

describe('canManageOpportunity', () => {
  // architecture/authorization.md §9's exact table.
  const cases: Array<[CompanyRole | null, boolean, boolean]> = [
    // role,            isNamedHiringManager, expected
    [null, false, false],
    ['VIEWER', false, false],
    ['VIEWER', true, false],
    ['HIRING_MANAGER', false, false],
    ['HIRING_MANAGER', true, true],
    ['RECRUITER', false, true],
    ['ADMIN', false, true],
    ['OWNER', false, true],
  ];

  it.each(cases)('role=%s hm=%s -> %s', (role, isHm, expected) => {
    expect(canManageOpportunity(actorWith(role), oppWith(isHm))).toBe(expected);
  });

  it('AC-4: a HIRING_MANAGER named on opportunity A but not B — true for A, false for B', () => {
    const actor = actorWith('HIRING_MANAGER');
    const opportunityA = oppWith(true);
    const opportunityB = oppWith(false);
    expect(canManageOpportunity(actor, opportunityA)).toBe(true);
    expect(canManageOpportunity(actor, opportunityB)).toBe(false);
  });

  it('AC-2: a platform PARTNER without company membership is denied', () => {
    const actor = actorWith(null, { platformRole: 'PARTNER' });
    expect(canManageOpportunity(actor, oppWith(false))).toBe(false);
  });

  it('a RECRUITER at a different company has no power here', () => {
    const actor = actorWith('RECRUITER', { companyId: 'other-company' });
    expect(canManageOpportunity(actor, oppWith(false))).toBe(false);
  });

  it('a HIRING_MANAGER demoted to VIEWER, still stale-referenced as hiringManagerId, does not regain power', () => {
    const actor = actorWith('VIEWER');
    expect(canManageOpportunity(actor, oppWith(true))).toBe(false);
  });
});

describe('assertCanManageOpportunity', () => {
  it('throws OPPORTUNITY_FORBIDDEN when denied', () => {
    expect(() => assertCanManageOpportunity(actorWith('VIEWER'), oppWith(false))).toThrow(
      expect.objectContaining({ code: 'OPPORTUNITY_FORBIDDEN' }),
    );
  });

  it('does not throw when allowed', () => {
    expect(() => assertCanManageOpportunity(actorWith('RECRUITER'), oppWith(false))).not.toThrow();
  });
});

describe('canActOnApplication', () => {
  // Same shape as canManageOpportunity, applied via the application's opportunity.
  const cases: Array<[CompanyRole | null, boolean, boolean]> = [
    [null, false, false],
    ['VIEWER', true, false],
    ['HIRING_MANAGER', false, false],
    ['HIRING_MANAGER', true, true],
    ['RECRUITER', false, true],
    ['ADMIN', false, true],
  ];

  it.each(cases)('role=%s hm=%s -> %s', (role, isHm, expected) => {
    expect(canActOnApplication(actorWith(role), { opportunity: oppWith(isHm) })).toBe(expected);
  });

  it('AC-2: a platform PARTNER without company membership is denied', () => {
    const actor = actorWith(null, { platformRole: 'PARTNER' });
    expect(canActOnApplication(actor, { opportunity: oppWith(false) })).toBe(false);
  });
});

describe('assertCanActOnApplication', () => {
  it('throws APPLICATION_FORBIDDEN when denied', () => {
    expect(() => assertCanActOnApplication(actorWith('VIEWER'), { opportunity: oppWith(false) })).toThrow(
      expect.objectContaining({ code: 'APPLICATION_FORBIDDEN' }),
    );
  });

  it('does not throw when allowed', () => {
    expect(() =>
      assertCanActOnApplication(actorWith('HIRING_MANAGER'), { opportunity: oppWith(true) }),
    ).not.toThrow();
  });
});

describe('canManageCompany', () => {
  const cases: Array<[CompanyRole | null, boolean]> = [
    [null, false],
    ['VIEWER', false],
    ['HIRING_MANAGER', false],
    ['RECRUITER', false],
    ['ADMIN', true],
    ['OWNER', true],
  ];

  it.each(cases)('role=%s -> %s', (role, expected) => {
    expect(canManageCompany(actorWith(role), COMPANY_ID)).toBe(expected);
  });

  it('AC-2: a platform PARTNER without company membership is denied', () => {
    expect(canManageCompany(actorWith(null, { platformRole: 'PARTNER' }), COMPANY_ID)).toBe(false);
  });

  it('AC-3: a VIEWER is denied — a write-capable predicate', () => {
    expect(canManageCompany(actorWith('VIEWER'), COMPANY_ID)).toBe(false);
  });
});
