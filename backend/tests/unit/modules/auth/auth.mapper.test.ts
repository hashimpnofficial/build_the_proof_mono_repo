import { describe, expect, it } from 'vitest';
import { toAuthResponseDto, toMeDto, toUserDto } from '@/modules/auth/auth.mapper.js';
import { aUser } from '../../../fixtures/users.js';

describe('toUserDto', () => {
  it('exposes exactly the agreed key set', () => {
    expect(Object.keys(toUserDto(aUser())).sort()).toEqual(
      ['id', 'email', 'displayName', 'role', 'emailVerified', 'createdAt'].sort(),
    );
  });

  it('never leaks status, updatedAt or lastLoginAt', () => {
    const dto = toUserDto(aUser());
    expect('status' in dto).toBe(false);
    expect('updatedAt' in dto).toBe(false);
    expect('lastLoginAt' in dto).toBe(false);
  });

  it('maps fields through unchanged', () => {
    const dto = toUserDto(aUser({ role: 'COMPANY_USER', emailVerified: true }));
    expect(dto.role).toBe('COMPANY_USER');
    expect(dto.emailVerified).toBe(true);
  });
});

function aMeInput(overrides: Partial<Parameters<typeof toMeDto>[0]> = {}) {
  return {
    ...aUser(),
    builderProfile: null,
    companyMemberships: [],
    ...overrides,
  };
}

describe('toMeDto', () => {
  it('exposes exactly the agreed key set', () => {
    expect(Object.keys(toMeDto(aMeInput())).sort()).toEqual(
      [
        'id',
        'email',
        'displayName',
        'role',
        'status',
        'emailVerified',
        'createdAt',
        'lastLoginAt',
        'onboardingCompletedAt',
        'onboardingStep',
        'builderProfile',
        'companyMemberships',
        'signInMethods',
        'twoFactorEnabled',
        'phone',
      ].sort(),
    );
  });

  it('reports sign-in methods without exposing the password hash', () => {
    expect(toMeDto(aMeInput()).signInMethods).toEqual({ password: false, google: false });
    const dto = toMeDto(aMeInput({ credential: { passwordHash: 'argon-hash' }, oauthAccounts: [{ provider: 'GOOGLE' }] }));
    expect(dto.signInMethods).toEqual({ password: true, google: true });
    expect(JSON.stringify(dto)).not.toContain('argon-hash');
    expect(toMeDto(aMeInput({ credential: { passwordHash: null }, oauthAccounts: [{ provider: 'GOOGLE' }] })).signInMethods).toEqual({ password: false, google: true });
  });

  it('builderProfile is null and companyMemberships is [] when neither exists yet', () => {
    const dto = toMeDto(aMeInput());
    expect(dto.builderProfile).toBeNull();
    expect(dto.companyMemberships).toEqual([]);
  });

  it('reports a real builderProfile and mapped companyMemberships when present', () => {
    const dto = toMeDto(
      aMeInput({
        builderProfile: { id: 'profile-1', username: 'aisha' },
        companyMemberships: [{ companyId: 'comp-1', role: 'OWNER', company: { displayName: 'Acme' } }],
      }),
    );
    expect(dto.builderProfile).toEqual({ id: 'profile-1', username: 'aisha' });
    expect(dto.companyMemberships).toEqual([{ companyId: 'comp-1', companyName: 'Acme', role: 'OWNER' }]);
  });
});

describe('toAuthResponseDto', () => {
  it('exposes exactly the agreed key set, nesting the user DTO', () => {
    const dto = toAuthResponseDto({
      user: aUser(),
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresIn: 900,
    });
    expect(Object.keys(dto).sort()).toEqual(['user', 'accessToken', 'expiresIn'].sort());
    expect(Object.keys(dto.user).sort()).toEqual(
      ['id', 'email', 'displayName', 'role', 'emailVerified', 'createdAt'].sort(),
    );
    expect(dto.accessToken).toBe('access-token');
    expect(dto).not.toHaveProperty('refreshToken');
    expect(dto.expiresIn).toBe(900);
  });
});
