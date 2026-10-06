import type { Request, Response } from 'express';
import { ok, okList } from '@/lib/response.js';
import * as service from './proof-public.service.js';
import { toPublicProofDto } from './proof-public.mapper.js';
import type { ListPublicProofsQuery } from './proof-public.schema.js';

export function createProofPublicController() {
  return {
    async listPublicProofs(req: Request, res: Response) {
      const query = req.query as unknown as ListPublicProofsQuery;
      const page = await service.listPublicProofs(query);
      res.status(200).json(okList(page.items.map(toPublicProofDto), { nextCursor: page.nextCursor ?? null, hasMore: page.hasMore }));
    },

    async getPublicProofBySlug(req: Request, res: Response) {
      const { slug } = req.params as { slug: string };
      const proof = await service.getPublicProofBySlug(slug);
      res.status(200).json(ok(toPublicProofDto(proof)));
    },

    async recordView(req: Request, res: Response) {
      const { slug } = req.params as { slug: string };
      const ip = req.ip || 'unknown';
      const userAgent = req.get('user-agent') || 'unknown';
      // req.auth might be undefined for unauthenticated users, which is fine
      await service.recordView(slug, ip, userAgent, req.auth ?? null);
      res.status(204).end();
    },

    async saveProof(req: Request, res: Response) {
      const { id } = req.params as { id: string };
      await service.saveProof(req.auth!, id);
      res.status(204).end();
    },

    async unsaveProof(req: Request, res: Response) {
      const { id } = req.params as { id: string };
      await service.unsaveProof(req.auth!, id);
      res.status(204).end();
    }
  };
}

export type ProofPublicController = ReturnType<typeof createProofPublicController>;
