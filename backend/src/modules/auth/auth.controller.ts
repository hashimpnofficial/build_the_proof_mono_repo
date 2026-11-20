import type { Request, Response } from 'express';
import type { EmailSender } from '@/lib/email/email-sender.js';
import { UnauthenticatedError } from '@/lib/errors.js';
import { ok } from '@/lib/response.js';
import { toAuthResponseDto, toMeDto } from './auth.mapper.js';
import * as service from './auth.service.js';
import type { TokenConfig } from './auth.service.js';

export interface AuthControllerDeps {
  tokenConfig: TokenConfig;
  emailSender: EmailSender;
}

function requestMeta(req: Request): { userAgent: string | null; ipAddress: string | null } {
  return {
    userAgent: req.headers['user-agent'] ?? null,
    ipAddress: req.ip ?? null,
  };
}

export const ROLE_HINT_COOKIE = 'btp_role';

export function createAuthController(deps: AuthControllerDeps) {
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: deps.tokenConfig.refreshTokenTtlSeconds * 1000,
    ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
  };

  const {maxAge:_maxAge,...clearCookieOptions}=cookieOptions;

  // Readable by the apps' edge middleware so signed-in people are sent to their dashboard. It only
  // steers redirects: every dashboard still verifies the real session, so a stale hint is harmless.
  const roleCookieOptions = { ...cookieOptions, httpOnly: false };
  const { httpOnly: _httpOnly, ...clearRoleCookieOptions } = clearCookieOptions;
  const setRoleHint = (res: Response, role: string | undefined) => {
    const hint = role === 'BUILDER' ? 'user' : role === 'COMPANY_USER' ? 'company' : null;
    if (hint) res.cookie(ROLE_HINT_COOKIE, hint, roleCookieOptions);
    else res.clearCookie(ROLE_HINT_COOKIE, clearRoleCookieOptions);
  };
  const clearRoleHint = (res: Response) => { res.clearCookie(ROLE_HINT_COOKIE, clearRoleCookieOptions); };

  return {
    async register(req: Request, res: Response): Promise<void> {
      const result = await service.register(req.body, deps.tokenConfig, requestMeta(req));
      res.cookie('refreshToken', result.refreshToken, cookieOptions);
      setRoleHint(res, result.user.role);
      res.status(201).json(ok(toAuthResponseDto(result)));
    },

    async login(req: Request, res: Response): Promise<void> {
      const result = await service.login(req.body, deps.tokenConfig, requestMeta(req));
      res.cookie('refreshToken', result.refreshToken, cookieOptions);
      setRoleHint(res, result.user.role);
      res.status(200).json(ok(toAuthResponseDto(result)));
    },

    async googleLogin(req: Request, res: Response): Promise<void> {
      const result = await service.googleLogin(req.body, deps.tokenConfig, {...requestMeta(req),origin:req.get('origin')});
      res.cookie('refreshToken', result.refreshToken, cookieOptions);
      setRoleHint(res, result.user.role);
      res.status(200).json(ok(toAuthResponseDto(result)));
    },

    async refresh(req: Request, res: Response): Promise<void> {
      const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;
      if (!refreshToken) {
        clearRoleHint(res);
        throw new UnauthenticatedError('REFRESH_TOKEN_INVALID');
      }
      let result: Awaited<ReturnType<typeof service.refresh>>;
      try {
        result = await service.refresh({ refreshToken }, deps.tokenConfig, requestMeta(req));
      } catch (error) {
        // A failed restore means there is no usable session: drop the redirect hint so the app
        // stops sending this browser to a dashboard it cannot open.
        if (error instanceof UnauthenticatedError) clearRoleHint(res);
        throw error;
      }
      res.cookie('refreshToken', result.refreshToken, cookieOptions);
      setRoleHint(res, result.role);
      res.status(200).json(ok({accessToken:result.accessToken,expiresIn:result.expiresIn}));
    },

    async logout(req: Request, res: Response): Promise<void> {
      const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;
      if (refreshToken) {
        await service.logout({ refreshToken });
      }
      res.clearCookie('refreshToken', clearCookieOptions);
      clearRoleHint(res);
      res.status(204).end();
    },

    async logoutAll(req: Request, res: Response): Promise<void> {
      await service.logoutAll(req.auth!.userId);
      res.clearCookie('refreshToken', clearCookieOptions);
      clearRoleHint(res);
      res.status(204).end();
    },

    async me(req: Request, res: Response): Promise<void> {
      const user = await service.me(req.auth!.userId);
      res.status(200).json(ok(toMeDto(user)));
    },

    async startTwoFactor(req: Request, res: Response): Promise<void> {
      res.status(200).json(ok(await service.startTwoFactorSetup(req.auth!.userId, req.body.currentPassword, deps.tokenConfig)));
    },

    async enableTwoFactor(req: Request, res: Response): Promise<void> {
      res.status(200).json(ok(await service.enableTwoFactor(req.auth!.userId, req.body.code, deps.tokenConfig)));
    },

    async disableTwoFactor(req: Request, res: Response): Promise<void> {
      await service.disableTwoFactor(req.auth!.userId, req.body, deps.tokenConfig);
      res.status(204).end();
    },

    async updateMe(req: Request, res: Response): Promise<void> {
      await service.updateAccountDetails(req.auth!.userId, req.body);
      const user = await service.me(req.auth!.userId);
      res.status(200).json(ok(toMeDto(user)));
    },

    async requestEmailChange(req: Request, res: Response): Promise<void> {
      await service.requestEmailChange(req.auth!.userId, req.body, deps.emailSender);
      res.status(202).json(ok({ sent: true }));
    },

    async confirmEmailChange(req: Request, res: Response): Promise<void> {
      await service.confirmEmailChange(req.body.token);
      res.status(200).json(ok({ confirmed: true }));
    },

    async deactivateAccount(req: Request, res: Response): Promise<void> {
      await service.deactivateAccount(req.auth!.userId, { currentPassword: req.body.currentPassword });
      res.clearCookie('refreshToken', clearCookieOptions);
      clearRoleHint(res);
      res.status(204).end();
    },

    async deleteAccount(req: Request, res: Response): Promise<void> {
      await service.deleteAccount(req.auth!.userId, { currentPassword: req.body.currentPassword });
      res.clearCookie('refreshToken', clearCookieOptions);
      clearRoleHint(res);
      res.status(204).end();
    },

    async changePassword(req: Request, res: Response): Promise<void> {
      await service.changePassword(req.auth!.userId, req.body);
      res.status(204).end();
    },

    async requestPasswordReset(req: Request, res: Response): Promise<void> {
      await service.requestPasswordReset(req.body, deps.emailSender);
      res.status(204).end();
    },

    async resetPassword(req: Request, res: Response): Promise<void> {
      await service.resetPassword(req.body);
      res.status(204).end();
    },

    async submitSurvey(req: Request, res: Response): Promise<void> {
      const user = await service.submitSurvey(req.auth!.userId, req.body);
      res.status(200).json(ok({ heardAboutSource: user.heardAboutSource, heardAboutOther: user.heardAboutOther }));
    },

    async updateOnboardingProgress(req: Request, res: Response): Promise<void> {
      await service.updateOnboardingProgress(req.auth!.userId, req.body);
      res.status(204).end();
    },
  };
}

export type AuthController = ReturnType<typeof createAuthController>;
