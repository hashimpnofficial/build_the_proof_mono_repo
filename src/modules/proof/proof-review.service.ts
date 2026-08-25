import { NotFoundError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './proof-review.repository.js';
import * as proofRepo from './proof.repository.js';
import { enforceTransition } from './proof.state.js';

// Proofs auto-publish on submit; this module is ADMIN-only moderation after
// the fact, not a pre-publication review queue.
export function createProofReviewService() {
  async function takedownProof(actor: Actor, proofId: string, reason: string) {
    const proof = await proofRepo.findById(proofId);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');

    enforceTransition(proof.status, 'takedown');

    return repo.takedownProof(proofId, actor.userId, reason);
  }

  async function reinstateProof(actor: Actor, proofId: string) {
    const proof = await proofRepo.findById(proofId);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');

    enforceTransition(proof.status, 'reinstate');

    return repo.reinstateProof(proofId, actor.userId);
  }

  return {
    takedownProof,
    reinstateProof,
  };
}
