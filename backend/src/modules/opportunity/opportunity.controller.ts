import type { Request, Response } from 'express';
import { ok, okList } from '@/lib/response.js';
import { toOpportunityDto } from './opportunity.mapper.js';
import type { OpportunityService, ListOpportunitiesInput } from './opportunity.service.js';

export interface OpportunityControllerDeps {
  opportunityService: OpportunityService;
  countApplications?: (opportunityId:string)=>Promise<number>;
}

// Single-entity responses (create/get/update) always report applicationCount:
// 0 â€” the Application table doesn't exist until ticket 120, so nothing can
// have an application yet regardless of how this value is sourced. Matches
// the injectable-stub default used at the list level (opportunity.service.ts).
const NO_APPLICATIONS = 0;

export function createOpportunityController(deps: OpportunityControllerDeps) {
  const countApplications=deps.countApplications??(async()=>NO_APPLICATIONS);
  return {
    async createOpportunity(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const opportunity = await deps.opportunityService.createOpportunity(companyId, req.auth!, req.body);
      res.status(201).json(ok(toOpportunityDto(opportunity, await countApplications(opportunity.id))));
    },

    async listOpportunities(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const page = await deps.opportunityService.listOpportunities(companyId, req.query as unknown as ListOpportunitiesInput);
      res.status(200).json(okList(page.items, { nextCursor: page.nextCursor, hasMore: page.hasMore }));
    },

    async getOpportunity(req: Request, res: Response): Promise<void> {
      const { id } = req.params as { id: string };
      const opportunity = await deps.opportunityService.getOpportunity(req.auth!, id);
      res.status(200).json(ok(toOpportunityDto(opportunity, await countApplications(opportunity.id))));
    },

    async updateOpportunity(req: Request, res: Response): Promise<void> {
      const { id } = req.params as { id: string };
      const opportunity = await deps.opportunityService.updateOpportunity(req.auth!, id, req.body);
      res.status(200).json(ok(toOpportunityDto(opportunity, await countApplications(opportunity.id))));
    },

    async deleteOpportunity(req: Request, res: Response): Promise<void> {
      const { id } = req.params as { id: string };
      await deps.opportunityService.deleteOpportunity(req.auth!, id);
      res.status(204).end();
    },

    async replaceSkills(req: Request, res: Response): Promise<void> {
      const { id } = req.params as { id: string };
      const opportunity = await deps.opportunityService.replaceSkills(req.auth!, id, req.body.skills);
      res.status(200).json(ok(toOpportunityDto(opportunity, await countApplications(opportunity.id))));
    },

    async publishOpportunity(req: Request, res: Response): Promise<void> {
      const { id } = req.params as { id: string };
      const opportunity = await deps.opportunityService.publishOpportunity(req.auth!, id);
      res.status(200).json(ok(toOpportunityDto(opportunity, await countApplications(opportunity.id))));
    },

    async closeOpportunity(req: Request, res: Response): Promise<void> {
      const { id } = req.params as { id: string };
      const opportunity = await deps.opportunityService.closeOpportunity(req.auth!, id);
      res.status(200).json(ok(toOpportunityDto(opportunity, await countApplications(opportunity.id))));
    },

    async archiveOpportunity(req: Request, res: Response): Promise<void> {
      const { id } = req.params as { id: string };
      const opportunity = await deps.opportunityService.archiveOpportunity(req.auth!, id);
      res.status(200).json(ok(toOpportunityDto(opportunity, await countApplications(opportunity.id))));
    },

    async restoreOpportunity(req: Request, res: Response): Promise<void> {
      const { id } = req.params as { id: string };
      const opportunity = await deps.opportunityService.restoreOpportunity(req.auth!, id);
      res.status(200).json(ok(toOpportunityDto(opportunity, await countApplications(opportunity.id))));
    },

    async duplicateOpportunity(req: Request, res: Response): Promise<void> {
      const { id } = req.params as { id: string };
      const opportunity = await deps.opportunityService.duplicateOpportunity(req.auth!, id);
      res.status(201).json(ok(toOpportunityDto(opportunity, await countApplications(opportunity.id))));
    },
  };
}

export type OpportunityController = ReturnType<typeof createOpportunityController>;
