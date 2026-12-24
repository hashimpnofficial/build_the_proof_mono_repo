import { withProofMedia, type MediaResolver } from '@/lib/media.js';
import type { Request, Response } from 'express';
import { ok, okList } from '@/lib/response.js';
import * as service from './proof-public.service.js';
import { toPublicProofDto } from './proof-public.mapper.js';
import { followState } from '@/modules/builder-profile/builder-follow.routes.js';
import type { ListPublicProofsQuery } from './proof-public.schema.js';

export function createProofPublicController(resolve:MediaResolver=async()=>null) {
  return {
    async listPublicProofs(req: Request, res: Response) {
      const query = req.query as unknown as ListPublicProofsQuery;
      const page = await service.listPublicProofs(query);
      res.status(200).json(okList(await Promise.all(page.items.map(async p=>({...await withProofMedia(toPublicProofDto(p),resolve,p.files),owner:{...toPublicProofDto(p).owner,avatarUrl:p.owner.builderProfile?.avatarObjectId?await resolve(p.owner.builderProfile.avatarObjectId):null}}))), { nextCursor: page.nextCursor ?? null, hasMore: page.hasMore }));
    },

    async getPublicProofBySlug(req: Request, res: Response) {
      const { slug } = req.params as { slug: string };
      const proof = await service.getPublicProofBySlug(slug);
      // The page shows the owner's follower count and, for a signed-in viewer, whether they follow.
      const follow = await followState(proof.ownerId, req.auth?.userId);
      res.status(200).json(ok({...await withProofMedia(toPublicProofDto(proof),resolve,proof.files,{pages:true}),owner:{...toPublicProofDto(proof).owner,...follow,avatarUrl:proof.owner.builderProfile?.avatarObjectId?await resolve(proof.owner.builderProfile.avatarObjectId):null}}));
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
