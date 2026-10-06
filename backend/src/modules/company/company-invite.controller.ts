import type { Request, Response } from 'express';
import { ok, okList } from '@/lib/response.js';
import { toMemberDto } from './company-member.mapper.js';
import { toInviteDto } from './company-invite.mapper.js';
import type { CompanyInviteService } from './company-invite.service.js';

export interface CompanyInviteControllerDeps {
  inviteService: CompanyInviteService;
}

// Backs both the company-scoped invite CRUD (nested under /companies/:companyId/invites)
// and the top-level, non-company-scoped token preview/accept pair — one service,
// one controller, two route files (company-invite.routes.ts and invite.routes.ts).
export function createCompanyInviteController(deps: CompanyInviteControllerDeps) {
  return {
    async createInvite(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const invite = await deps.inviteService.createInvite(companyId, req.auth!, req.body);
      res.status(201).json(ok(toInviteDto(invite)));
    },

    async listInvites(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const invites = await deps.inviteService.listInvites(companyId);
      res.status(200).json(okList(invites.map(toInviteDto), { nextCursor: null, hasMore: false }));
    },

    async revokeInvite(req: Request, res: Response): Promise<void> {
      const { companyId, inviteId } = req.params as { companyId: string; inviteId: string };
      await deps.inviteService.revokeInvite(companyId, inviteId);
      res.status(204).end();
    },

    async previewInvite(req: Request, res: Response): Promise<void> {
      const { token } = req.params as { token: string };
      const preview = await deps.inviteService.previewInvite(token);
      res.status(200).json(ok(preview));
    },

    async acceptInvite(req: Request, res: Response): Promise<void> {
      const member = await deps.inviteService.acceptInvite(req.auth!, req.body.token);
      res.status(201).json(ok(toMemberDto(member)));
    },
  };
}

export type CompanyInviteController = ReturnType<typeof createCompanyInviteController>;
