import type { Request, Response } from 'express';
import { ok } from '@/lib/response.js';

export function createBuilderResumeController(deps: { resumeService: any }) {
  const { resumeService } = deps;

  return {
    async createUploadUrl(req: Request, res: Response) {
      const { filename, contentType, sizeBytes } = req.body;
      const urlInfo = await resumeService.createUploadUrl(req.auth!, filename, contentType, sizeBytes);
      res.status(200).json(ok(urlInfo));
    },

    async completeUpload(req: Request, res: Response) {
      const { objectId } = req.params as { objectId: string };
      await resumeService.completeUpload(req.auth!, objectId);
      res.status(200).json(ok({ success: true }));
    },

    async getResumeUrl(req: Request, res: Response) {
      const { username } = req.query as { username?: string };
      const url = await resumeService.getResumeUrl(req.auth!, username);
      res.status(200).json(ok({ url }));
    },

    async deleteResume(req: Request, res: Response) {
      await resumeService.deleteResume(req.auth!);
      res.status(200).json(ok({ success: true }));
    }
  };
}

export type BuilderResumeController = ReturnType<typeof createBuilderResumeController>;
