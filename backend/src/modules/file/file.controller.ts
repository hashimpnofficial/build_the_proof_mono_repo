import type { Request, Response } from 'express';
import { ok } from '@/lib/response.js';
import { fileUrlQuery } from './file.schema.js';
import type { createFileService } from './file.service.js';

export interface FileControllerDeps {
  fileService: ReturnType<typeof createFileService>;
}

export function createFileController(deps: FileControllerDeps) {
  return {
    async getUrl(req: Request, res: Response): Promise<void> {
      const { objectId } = req.params as { objectId: string };
      const dto = await deps.fileService.getSignedUrl(objectId, req.auth, fileUrlQuery.parse(req.query).page);
      res.status(200).json(ok(dto));
    },

    async remove(req: Request, res: Response): Promise<void> {
      const { objectId } = req.params as { objectId: string };
      await deps.fileService.deleteObject(objectId, req.auth!);
      res.status(204).end();
    },
  };
}

export type FileController = ReturnType<typeof createFileController>;
