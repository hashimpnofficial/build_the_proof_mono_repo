import type { Request, Response } from 'express';
import type { createProofReviewService } from './proof-review.service.js';

export function createProofReviewController(deps: { reviewService: ReturnType<typeof createProofReviewService> }) {
  const { reviewService } = deps;

  async function takedownProof(req: Request, res: Response) {
    const { id } = req.params as { id: string };
    const proof = await reviewService.takedownProof(req.auth!, id, req.body.reason);
    res.json({ data: proof });
  }

  async function reinstateProof(req: Request, res: Response) {
    const { id } = req.params as { id: string };
    const proof = await reviewService.reinstateProof(req.auth!, id);
    res.json({ data: proof });
  }

  return {
    takedownProof,
    reinstateProof,
  };
}
