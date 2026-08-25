import type { Request, Response } from 'express';
import { ok } from '@/lib/response.js';
import * as service from './proof-analytics.service.js';

export function createProofAnalyticsController() {
  return {
    async getProofAnalytics(req: Request, res: Response) {
      const { id } = req.params as { id: string };
      const analytics = await service.getProofAnalytics(req.auth!, id);
      res.status(200).json(ok(analytics));
    },

    async getAnalyticsSummary(req: Request, res: Response) {
      const summary = await service.getAnalyticsSummary(req.auth!);
      res.status(200).json(ok(summary));
    }
  };
}

export type ProofAnalyticsController = ReturnType<typeof createProofAnalyticsController>;
