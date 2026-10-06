import { describe, expect, it } from 'vitest';
import { aMemberWithUser } from '../../../fixtures/members.js';
import { toMemberDto } from '@/modules/company/company-member.mapper.js';

describe('toMemberDto', () => {
  it('exposes exactly the agreed fields (api/company.md §4)', () => {
    const dto = toMemberDto(aMemberWithUser());
    expect(Object.keys(dto).sort()).toEqual(['id', 'role', 'status', 'joinedAt', 'user'].sort());
    expect(Object.keys(dto.user).sort()).toEqual(['id', 'displayName', 'email'].sort());
  });

  it('draws values field by field, including the nested user', () => {
    const member = aMemberWithUser({ role: 'OWNER', user: { id: 'u9', displayName: 'Ravi Kulkarni', email: 'ravi@example.com' } });
    const dto = toMemberDto(member);
    expect(dto.role).toBe('OWNER');
    expect(dto.user).toEqual({ id: 'u9', displayName: 'Ravi Kulkarni', email: 'ravi@example.com' });
  });
});
