import { describe, expect, it } from 'vitest';
import type { CompanyRole } from '@prisma/client';
import type { Actor } from '@/types/actor.js';
import { hasCompanyRole } from '@/lib/policy.js';

const COMPANY_A = 'company-a';
const COMPANY_B = 'company-b';

function actorWith(memberships: Array<{ companyId: string; role: CompanyRole }>, platformRole: Actor['platformRole'] = 'COMPANY_USER'): Actor {
  return { userId: 'user-1', platformRole, memberships };
}

const ROLES: CompanyRole[] = ['VIEWER', 'HIRING_MANAGER', 'RECRUITER', 'ADMIN', 'OWNER'];
// Rank order low → high, mirrors authorization.md §1's table exactly.
const RANK_ORDER: CompanyRole[] = ['VIEWER', 'HIRING_MANAGER', 'RECRUITER', 'ADMIN', 'OWNER'];

describe('hasCompanyRole — every (actual role) x (minimum role) combination', () => {
  const cases: Array<[CompanyRole, CompanyRole, boolean]> = [];
  for (const actual of ROLES) {
    for (const min of ROLES) {
      const actualRank = RANK_ORDER.indexOf(actual);
      const minRank = RANK_ORDER.indexOf(min);
      cases.push([actual, min, actualRank >= minRank]);
    }
  }

  it.each(cases)('member role=%s, minimum=%s → %s', (actual, min, expected) => {
    const actor = actorWith([{ companyId: COMPANY_A, role: actual }]);
    expect(hasCompanyRole(actor, COMPANY_A, min)).toBe(expected);
  });
});

describe('hasCompanyRole — no membership', () => {
  it('denies a non-admin actor with no membership at all', () => {
    const actor = actorWith([]);
    expect(hasCompanyRole(actor, COMPANY_A, 'VIEWER')).toBe(false);
  });

  it('denies when the actor is a member of a different company', () => {
    const actor = actorWith([{ companyId: COMPANY_B, role: 'OWNER' }]);
    expect(hasCompanyRole(actor, COMPANY_A, 'VIEWER')).toBe(false);
  });

  it('checks only the named company when the actor belongs to several', () => {
    const actor = actorWith([
      { companyId: COMPANY_A, role: 'VIEWER' },
      { companyId: COMPANY_B, role: 'OWNER' },
    ]);
    expect(hasCompanyRole(actor, COMPANY_A, 'RECRUITER')).toBe(false);
    expect(hasCompanyRole(actor, COMPANY_B, 'RECRUITER')).toBe(true);
  });
});

describe('hasCompanyRole — platform PARTNER short-circuit', () => {
  it('a platform PARTNER is denied every check for a company they have no membership in', () => {
    const actor = actorWith([], 'PARTNER');
    for (const min of ROLES) {
      expect(hasCompanyRole(actor, COMPANY_A, min)).toBe(false);
    }
  });

  it('a platform PARTNER is denied even for a company that does not appear in memberships at all', () => {
    const actor = actorWith([{ companyId: COMPANY_B, role: 'VIEWER' }], 'PARTNER');
    expect(hasCompanyRole(actor, 'some-other-company-entirely', 'OWNER')).toBe(false);
  });

  it('a non-admin platform role with the exact same shape does not get the bypass', () => {
    const actor = actorWith([], 'MENTOR');
    expect(hasCompanyRole(actor, COMPANY_A, 'VIEWER')).toBe(false);
  });
});
