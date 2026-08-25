import { describe, expect, it } from 'vitest';
import {
  listMembersQuery,
  memberIdParam,
  transferOwnershipBody,
  updateMemberRoleBody,
} from '@/modules/company/company-member.schema.js';

const VALID_UUID = '9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b';

describe('memberIdParam', () => {
  it('accepts two valid uuids', () => {
    expect(memberIdParam.safeParse({ companyId: VALID_UUID, memberId: VALID_UUID }).success).toBe(true);
  });

  it('rejects a non-uuid memberId', () => {
    expect(memberIdParam.safeParse({ companyId: VALID_UUID, memberId: 'nope' }).success).toBe(false);
  });
});

describe('listMembersQuery', () => {
  it('defaults status to ACTIVE', () => {
    const result = listMembersQuery.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.status).toBe('ACTIVE');
  });

  it('accepts an explicit role and status', () => {
    const result = listMembersQuery.safeParse({ role: 'RECRUITER', status: 'REMOVED' });
    expect(result.success).toBe(true);
  });

  it('rejects an unrecognised role', () => {
    expect(listMembersQuery.safeParse({ role: 'CEO' }).success).toBe(false);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(listMembersQuery.safeParse({ q: 'x' }).success).toBe(false);
  });
});

describe('updateMemberRoleBody', () => {
  it('accepts every CompanyRole, including OWNER — rejection is a service-layer decision', () => {
    for (const role of ['OWNER', 'ADMIN', 'RECRUITER', 'HIRING_MANAGER', 'VIEWER']) {
      expect(updateMemberRoleBody.safeParse({ role }).success).toBe(true);
    }
  });

  it('rejects a missing role', () => {
    expect(updateMemberRoleBody.safeParse({}).success).toBe(false);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(updateMemberRoleBody.safeParse({ role: 'ADMIN', status: 'REMOVED' }).success).toBe(false);
  });
});

describe('transferOwnershipBody', () => {
  it('accepts a valid toUserId', () => {
    expect(transferOwnershipBody.safeParse({ toUserId: VALID_UUID }).success).toBe(true);
  });

  it('rejects a non-uuid toUserId', () => {
    expect(transferOwnershipBody.safeParse({ toUserId: 'nope' }).success).toBe(false);
  });
});
