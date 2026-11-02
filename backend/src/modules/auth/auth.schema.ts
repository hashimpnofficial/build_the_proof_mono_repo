import { z } from 'zod';
import { email, password } from '@/lib/validators.js';

export const registerBody = z
  .object({
    email,
    password,
    displayName: z.string().trim().min(2).max(120),
    role: z.enum(['BUILDER', 'COMPANY_USER']).default('BUILDER'),
  })
  .strict();

export const loginBody = z
  .object({
    email,
    password: z.string().min(1),
    otp: z.string().trim().min(1).max(32).optional(),
  })
  .strict();

export const refreshBody = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .strict();

export const logoutBody = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .strict();

export const changePasswordBody = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: password,
  })
  .strict();

export const requestPasswordResetBody = z
  .object({
    email,
  })
  .strict();

export const resetPasswordBody = z
  .object({
    token: z.string().min(1),
    newPassword: password,
  })
  .strict();

// Signup survey answered once by every new user, regardless of role, before
// the role-specific onboarding wizard. OTHER requires a free-text follow-up.
export const surveyBody = z
  .object({
    heardAboutSource: z.enum([
      'SEARCH_ENGINE',
      'SOCIAL_MEDIA',
      'FRIEND_REFERRAL',
      'COLLEGE_UNIVERSITY',
      'JOB_BOARD',
      'BLOG_ARTICLE',
      'OTHER',
    ]),
    heardAboutOther: z.string().trim().min(1).max(200).optional(),
  })
  .strict()
  .refine((data) => data.heardAboutSource !== 'OTHER' || !!data.heardAboutOther, {
    message: 'heardAboutOther is required when heardAboutSource is OTHER',
    path: ['heardAboutOther'],
  });

export type SurveyBody = z.infer<typeof surveyBody>;

export const googleLoginBody = z
  .object({
    code: z.string().min(1),
    app: z.enum(['builder', 'company']),
  })
  .strict();

export const updateOnboardingBody = z
  .object({
    step: z.number().int().min(0),
    isComplete: z.boolean().optional(),
  })
  .strict();

export const updateMeBody = z
  .object({
    displayName: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().max(32).regex(/^[0-9+()\-.\s]*$/, 'Use digits, spaces and + ( ) - only').nullable().optional(),
  })
  .strict()
  .refine((v) => v.displayName !== undefined || v.phone !== undefined, { message: 'Nothing to update' });

export const requestEmailChangeBody = z.object({ newEmail: email, currentPassword: z.string().min(1) }).strict();
export const confirmEmailChangeBody = z.object({ token: z.string().min(16).max(200) }).strict();

// Accounts with a password must confirm it; Google-only accounts confirm with the typed word alone.
export const deactivateAccountBody = z
  .object({
    confirmation: z.literal('DEACTIVATE'),
    currentPassword: z.string().min(1).optional(),
  })
  .strict();

export const deleteAccountBody = z
  .object({
    confirmation: z.literal('DELETE'),
    currentPassword: z.string().min(1).optional(),
  })
  .strict();

export const twoFactorSetupBody = z.object({ currentPassword: z.string().min(1) }).strict();
export const twoFactorEnableBody = z.object({ code: z.string().trim().min(6).max(12) }).strict();
export const twoFactorDisableBody = z.object({ currentPassword: z.string().min(1), code: z.string().trim().min(6).max(32) }).strict();
