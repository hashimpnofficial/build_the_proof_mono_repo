import { describe, expect, it } from 'vitest';
import { anInviteWithInviter } from '../../../fixtures/invites.js';
import { toInviteDto, toInvitePreviewDto } from '@/modules/company/company-invite.mapper.js';

describe('toInviteDto', () => {
  it('exposes exactly the agreed fields (api/company.md §5)', () => {
    const dto = toInviteDto(anInviteWithInviter());
    expect(Object.keys(dto).sort()).toEqual(
      ['id', 'email', 'role', 'status', 'expiresAt', 'createdAt', 'invitedBy'].sort(),
    );
    expect(Object.keys(dto.invitedBy).sort()).toEqual(['id', 'displayName'].sort());
  });

  it('never leaks the token hash', () => {
    const dto = toInviteDto(anInviteWithInviter());
    expect('tokenHash' in dto).toBe(false);
  });
});

describe('toInvitePreviewDto', () => {
  it('exposes exactly the agreed fields — no company id, no member list (api/company.md §5)', () => {
    const dto = toInvitePreviewDto({
      companyDisplayName: 'Orbit Commerce',
      companySlug: 'orbit-commerce',
      companyLogoUrl: null,
      role: 'RECRUITER',
      email: 'arjun@example.com',
      expiresAt: new Date(),
      requiresRegistration: true,
    });
    expect(Object.keys(dto).sort()).toEqual(['company', 'role', 'email', 'expiresAt', 'requiresRegistration'].sort());
    expect(Object.keys(dto.company).sort()).toEqual(['displayName', 'slug', 'logoUrl'].sort());
  });
});
