import type { Request, Response } from 'express';
import { ok } from '@/lib/response.js';
import * as service from './company-verification.service.js';
import type { createFileService } from '@/modules/file/file.service.js';

export interface CompanyVerificationControllerDeps {
  fileService: Pick<ReturnType<typeof createFileService>, 'createUpload' | 'completeUpload'>;
}

export function createCompanyVerificationController(deps: CompanyVerificationControllerDeps) {
  return {
    async submitVerification(req: Request, res: Response) {
      const { companyId } = req.params as { companyId: string };
      const result = await service.submitVerification(req.auth!, companyId);
      res.status(200).json(ok(result));
    },

    async createDocumentUploadUrl(req: Request, res: Response) {
      const { companyId } = req.params as { companyId: string };
      const presigned = await service.createDocumentUploadUrl(req.auth!, companyId, req.body, deps.fileService);
      res.status(200).json(ok(presigned));
    },

    async completeDocumentUpload(req: Request, res: Response) {
      const { companyId, objectId } = req.params as { companyId: string; objectId: string };
      const { label } = req.body as { label?: string };
      const document = await service.completeDocumentUpload(req.auth!, companyId, objectId, label, deps.fileService);
      res.status(200).json(ok(document));
    },

    async approveCompany(req: Request, res: Response) {
      const { companyId } = req.params as { companyId: string };
      const result = await service.approveCompany(req.auth!, companyId);
      res.status(200).json(ok(result));
    },

    async rejectCompany(req: Request, res: Response) {
      const { companyId } = req.params as { companyId: string };
      const { reason } = req.body as { reason: string };
      const result = await service.rejectCompany(req.auth!, companyId, reason);
      res.status(200).json(ok(result));
    },

    async suspendCompany(req: Request, res: Response) {
      const { companyId } = req.params as { companyId: string };
      const { reason } = req.body as { reason: string };
      const result = await service.suspendCompany(req.auth!, companyId, reason);
      res.status(200).json(ok(result));
    },

    async reinstateCompany(req: Request, res: Response) {
      const { companyId } = req.params as { companyId: string };
      const result = await service.reinstateCompany(req.auth!, companyId);
      res.status(200).json(ok(result));
    },

    async getVerificationStatus(req: Request, res: Response) {
      const { companyId } = req.params as { companyId: string };
      const result = await service.getVerificationStatus(req.auth!, companyId);
      res.status(200).json(ok(result));
    }
  };
}

export type CompanyVerificationController = ReturnType<typeof createCompanyVerificationController>;
