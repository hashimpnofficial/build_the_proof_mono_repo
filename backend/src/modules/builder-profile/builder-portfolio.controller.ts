import { withProofMedia, type MediaResolver } from '@/lib/media.js';
import type { Request, Response } from 'express';
import { ok, okList } from '@/lib/response.js';
import * as service from './builder-portfolio.service.js';
import { listPublicProofs } from '@/modules/proof/proof-public.service.js';
import { toPublicProofDto } from '@/modules/proof/proof-public.mapper.js';
import type { ListPublicProofsQuery } from '@/modules/proof/proof-public.schema.js';

export function createBuilderPortfolioController(resolve:MediaResolver=async()=>null) {
  return {
    async getPublicProfile(req: Request, res: Response) {
      const { username } = req.params as { username: string };
      // req.auth is optional here
      const profile = await service.getPublicProfile(username, req.auth ?? null);
      res.status(200).json(ok({...profile,avatarUrl:profile.avatarObjectId?await resolve(profile.avatarObjectId):null}));
    },

    async getPublicProfileProofs(req: Request, res: Response) {
      const { username } = req.params as { username: string };
      // First ensure the profile is visible to the user
      await service.getPublicProfile(username, req.auth ?? null);

      const query = req.query as unknown as ListPublicProofsQuery;
      
      const page = await listPublicProofs({
        ...query,
        ownerUsername: username, // injected by our route logic
      } as Parameters<typeof listPublicProofs>[0]);

      res.status(200).json(okList(await Promise.all(page.items.map(p=>withProofMedia(toPublicProofDto(p),resolve,p.files))), { nextCursor: page.nextCursor ?? null, hasMore: page.hasMore }));
    },

    async getProfileStrength(req: Request, res: Response) {
      const strength = await service.getProfileStrength(req.auth!);
      res.status(200).json(ok(strength));
    }
  };
}

export type BuilderPortfolioController = ReturnType<typeof createBuilderPortfolioController>;
