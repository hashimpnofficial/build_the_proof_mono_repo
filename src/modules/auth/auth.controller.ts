import type { Request, Response } from 'express';
import type { EmailSender } from '@/lib/email/email-sender.js';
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

export function createAuthController(deps: AuthControllerDeps) {
  return {
    async register(req: Request, res: Response): Promise<void> {
      const result = await service.register(req.body, deps.tokenConfig, requestMeta(req));
      res.status(201).json(ok(toAuthResponseDto(result)));
    },

    async login(req: Request, res: Response): Promise<void> {
      const result = await service.login(req.body, deps.tokenConfig, requestMeta(req));
      res.status(200).json(ok(toAuthResponseDto(result)));
    },

    async refresh(req: Request, res: Response): Promise<void> {
      const result = await service.refresh(req.body, deps.tokenConfig, requestMeta(req));
      res.status(200).json(ok(result));
    },

    async logout(req: Request, res: Response): Promise<void> {
      await service.logout(req.body);
      res.status(204).end();
    },

    async logoutAll(req: Request, res: Response): Promise<void> {
      await service.logoutAll(req.auth!.userId);
      res.status(204).end();
    },

    async me(req: Request, res: Response): Promise<void> {
      const user = await service.me(req.auth!.userId);
      res.status(200).json(ok(toMeDto(user)));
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
  };
}

export type AuthController = ReturnType<typeof createAuthController>;
