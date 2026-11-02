import type { PlatformRole, User, UserStatus } from '@prisma/client';

export function aUser(overrides: Partial<User> = {}): User {
  return {
    id: 'user-1',
    email: 'aisha@example.com',
    emailVerified: false,
    role: 'BUILDER' as PlatformRole,
    status: 'ACTIVE' as UserStatus,
    displayName: 'Aisha Khan',
    createdAt: new Date('2026-08-06T10:30:00.000Z'),
    updatedAt: new Date('2026-08-06T10:30:00.000Z'),
    lastLoginAt: null,
    lastSeenAt: null,
    phone: null,
    heardAboutSource: null,
    heardAboutOther: null,
    notificationPreferences: {}, onboardingStep: 0,
    onboardingCompletedAt: null,
    twoFactorEnabled: false,
    twoFactorSecret: null,
    twoFactorRecoveryCodes: [],
    ...overrides,
  };
}
