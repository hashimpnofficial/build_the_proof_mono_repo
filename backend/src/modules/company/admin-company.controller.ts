import type { Request, Response } from 'express';
import { okList } from '@/lib/response.js';
import type { AdminCompanyService } from './admin-company.service.js';
import type { ListAdminCompaniesInput } from './admin-company.service.js';

export interface AdminCompanyControllerDeps {
  adminCompanyService: AdminCompanyService;
}

export function createAdminCompanyController(deps: AdminCompanyControllerDeps) {
  return {
    async listCompanies(req: Request, res: Response): Promise<void> {
      const query = req.query as unknown as ListAdminCompaniesInput;
      const page = await deps.adminCompanyService.listCompanies(query);
      res.status(200).json(okList(page.items, { nextCursor: page.nextCursor, hasMore: page.hasMore }));
    },
  };
}

export type AdminCompanyController = ReturnType<typeof createAdminCompanyController>;
