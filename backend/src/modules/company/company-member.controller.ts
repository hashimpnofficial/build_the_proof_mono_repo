import type { Request, Response } from 'express';
import type { CompanyRole, MemberStatus } from '@prisma/client';
import { ok, okList } from '@/lib/response.js';
import { toMemberDto } from './company-member.mapper.js';
import type { CompanyMemberService } from './company-member.service.js';

export interface CompanyMemberControllerDeps {
  memberService: CompanyMemberService;
}

export function createCompanyMemberController(deps: CompanyMemberControllerDeps) {
  return {
    async listMembers(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const query = req.query as unknown as { role?: CompanyRole; status: MemberStatus };
      const members = await deps.memberService.listMembers(companyId, query);
      res.status(200).json(okList(members.map(toMemberDto), { nextCursor: null, hasMore: false }));
    },

    async updateMemberRole(req: Request, res: Response): Promise<void> {
      const { companyId, memberId } = req.params as { companyId: string; memberId: string };
      const member = await deps.memberService.updateMemberRole(companyId, memberId, req.body.role);
      res.status(200).json(ok(toMemberDto(member)));
    },

    async removeMember(req: Request, res: Response): Promise<void> {
      const { companyId, memberId } = req.params as { companyId: string; memberId: string };
      await deps.memberService.removeMember(companyId, memberId);
      res.status(204).end();
    },

    async transferOwnership(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const result = await deps.memberService.transferOwnership(req.auth!, companyId, req.body.toUserId);
      res.status(200).json(ok({ newOwner: toMemberDto(result.newOwner), previousOwner: toMemberDto(result.previousOwner) }));
    },
  };
}

export type CompanyMemberController = ReturnType<typeof createCompanyMemberController>;
