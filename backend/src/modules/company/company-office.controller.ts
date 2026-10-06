import type { Request, Response } from 'express';
import { ok, okList } from '@/lib/response.js';
import { toOfficeDto } from './company-office.mapper.js';
import type { CompanyOfficeService } from './company-office.service.js';

export interface CompanyOfficeControllerDeps {
  officeService: CompanyOfficeService;
}

export function createCompanyOfficeController(deps: CompanyOfficeControllerDeps) {
  return {
    async listOffices(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const offices = await deps.officeService.listOffices(companyId);
      res.status(200).json(okList(offices.map(toOfficeDto), { nextCursor: null, hasMore: false }));
    },

    async createOffice(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const office = await deps.officeService.createOffice(companyId, req.body);
      res.status(201).json(ok(toOfficeDto(office)));
    },

    async updateOffice(req: Request, res: Response): Promise<void> {
      const { companyId, officeId } = req.params as { companyId: string; officeId: string };
      const office = await deps.officeService.updateOffice(companyId, officeId, req.body);
      res.status(200).json(ok(toOfficeDto(office)));
    },

    async deleteOffice(req: Request, res: Response): Promise<void> {
      const { companyId, officeId } = req.params as { companyId: string; officeId: string };
      await deps.officeService.deleteOffice(companyId, officeId);
      res.status(204).end();
    },
  };
}

export type CompanyOfficeController = ReturnType<typeof createCompanyOfficeController>;
