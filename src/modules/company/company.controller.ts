import type { Request, Response } from 'express';
import { ok, okList } from '@/lib/response.js';
import { toPresignedUploadDto } from '@/modules/file/file.mapper.js';
import { toCompanyDto } from './company.mapper.js';
import type { CompanyResult, CompanyService } from './company.service.js';

export interface CompanyControllerDeps {
  companyService: CompanyService;
}

function toDto(result: CompanyResult) {
  return toCompanyDto(result.company, result.memberCount, result.yourRole, result.logoUrl);
}

export function createCompanyController(deps: CompanyControllerDeps) {
  return {
    async createCompany(req: Request, res: Response): Promise<void> {
      const result = await deps.companyService.createCompany(req.auth!, req.body);
      res.status(201).json(ok(toDto(result)));
    },

    async listCompanies(req: Request, res: Response): Promise<void> {
      const query = req.query as unknown as { limit: number; cursor?: string };
      const page = await deps.companyService.listCompanies(req.auth!, query);
      res.status(200).json(okList(page.items.map(toDto), { nextCursor: page.nextCursor, hasMore: page.hasMore }));
    },

    async getCompany(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const result = await deps.companyService.getCompany(req.auth!, companyId);
      res.status(200).json(ok(toDto(result)));
    },

    async updateCompany(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const result = await deps.companyService.updateCompany(req.auth!, companyId, req.body);
      res.status(200).json(ok(toDto(result)));
    },

    async deleteCompany(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      await deps.companyService.deleteCompany(companyId);
      res.status(204).end();
    },

    async createLogoUploadUrl(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const presigned = await deps.companyService.createLogoUploadUrl(companyId, req.body, req.auth!);
      res.status(200).json(ok(toPresignedUploadDto(presigned)));
    },

    async completeLogoUpload(req: Request, res: Response): Promise<void> {
      const { companyId, objectId } = req.params as { companyId: string; objectId: string };
      const result = await deps.companyService.completeLogoUpload(companyId, objectId, req.auth!);
      res.status(200).json(ok(toDto(result)));
    },

    async updateCareerPage(req: Request, res: Response): Promise<void> {
      const { companyId } = req.params as { companyId: string };
      const result = await deps.companyService.updateCareerPage(req.auth!, companyId, req.body);
      res.status(200).json(ok(toDto(result)));
    },
  };
}

export type CompanyController = ReturnType<typeof createCompanyController>;
