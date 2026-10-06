import type { Request, Response } from 'express';
import * as service from './proof-curation.service.js';

export function createProofCurationController(dependencies: { curationService: typeof service }) {
  const { curationService } = dependencies;

  return {
    featureProof: async (req: Request, res: Response) => {
      const { id } = req.params as { id: string };
      const proof = await curationService.featureProof(req.auth!, id);
      res.json({ data: proof });
    },

    unfeatureProof: async (req: Request, res: Response) => {
      const { id } = req.params as { id: string };
      const proof = await curationService.unfeatureProof(req.auth!, id);
      res.json({ data: proof });
    },

    archiveProof: async (req: Request, res: Response) => {
      const { id } = req.params as { id: string };
      const proof = await curationService.archiveProof(req.auth!, id);
      res.json({ data: proof });
    },

    restoreProof: async (req: Request, res: Response) => {
      const { id } = req.params as { id: string };
      const result = await curationService.restoreProof(req.auth!, id);
      res.json({ data: result.proof, meta: { downgradedFromFeatured: result.downgraded } });
    },

    getHistory: async (req: Request, res: Response) => {
      const { id } = req.params as { id: string };
      const history = await curationService.getHistory(req.auth!, id);
      res.json({ data: history });
    }
  };
}
