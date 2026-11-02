import type { CompanyRole, User } from '@prisma/client';

export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  role: User['role'];
  emailVerified: boolean;
  createdAt: Date;
}

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt,
  };
}

export interface MeDto {
  id: string;
  email: string;
  displayName: string;
  role: User['role'];
  status: User['status'];
  emailVerified: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
  onboardingStep: number;
  onboardingCompletedAt: Date | null;
  builderProfile: { id: string; username: string } | null;
  companyMemberships: Array<{ companyId: string; companyName: string; role: CompanyRole }>;
  /** Which ways this account can sign in; never exposes the hash itself. */
  signInMethods: { password: boolean; google: boolean };
  twoFactorEnabled: boolean;
  phone: string | null;
}

export interface MeInput extends User {
  builderProfile: { id: string; username: string } | null;
  companyMemberships: Array<{ companyId: string; role: CompanyRole; company: { displayName: string } }>;
  credential?: { passwordHash: string | null } | null;
  oauthAccounts?: Array<{ provider: string }>;
}

export function toMeDto(user: MeInput): MeDto {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    onboardingStep: user.onboardingStep,
    onboardingCompletedAt: user.onboardingCompletedAt,
    builderProfile: user.builderProfile,
    companyMemberships: user.companyMemberships.map((m) => ({
      companyId: m.companyId,
      companyName: m.company.displayName,
      role: m.role,
    })),
    twoFactorEnabled: user.twoFactorEnabled,
    phone: user.phone ?? null,
    signInMethods: {
      password: user.credential?.passwordHash != null,
      google: (user.oauthAccounts ?? []).some((account) => account.provider === 'GOOGLE'),
    },
  };
}

export interface AuthResponseDto {
  user: UserDto;
  accessToken: string;
  expiresIn: number;
}

export function toAuthResponseDto(input: {
  user: User;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}): AuthResponseDto {
  return {
    user: toUserDto(input.user),
    accessToken: input.accessToken,
    expiresIn: input.expiresIn,
  };
}
