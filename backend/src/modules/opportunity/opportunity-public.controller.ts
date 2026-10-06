import type { Request, Response } from 'express';
import { ok, okList } from '@/lib/response.js';
import type { OpportunityPublicService, ListPublicOpportunitiesInput } from './opportunity-public.service.js';

export interface OpportunityPublicControllerDeps {
  opportunityPublicService: OpportunityPublicService;
}

export function createOpportunityPublicController(deps: OpportunityPublicControllerDeps) {
  return {
    async listPublicOpportunities(req: Request, res: Response): Promise<void> {
      const page = await deps.opportunityPublicService.listPublicOpportunities(
        req.query as unknown as ListPublicOpportunitiesInput,
      );
      res.status(200).json(okList(page.items, { nextCursor: page.nextCursor, hasMore: page.hasMore }));
    },

    async getPublicOpportunity(req: Request, res: Response): Promise<void> {
      const { companySlug, slug } = req.params as { companySlug: string; slug: string };
      const opportunity = await deps.opportunityPublicService.getPublicOpportunity(companySlug, slug, req.auth ?? null);
      res.status(200).json(ok(opportunity));
    },
  };
}

export type OpportunityPublicController = ReturnType<typeof createOpportunityPublicController>;
