import { ConflictError } from '@/lib/errors.js';
import type { ProofStatus } from '@prisma/client';

// Proofs auto-publish on submit — there is no mentor review queue. ADMIN can
// take a published proof down (visibility only; the owner keeps editing
// rights) and reinstate it later.
export type ProofAction = 'submit' | 'takedown' | 'reinstate' | 'feature' | 'unfeature' | 'archive' | 'restore';

const TRANSITIONS: Record<ProofAction, { from: ProofStatus[]; to: ProofStatus }> = {
  submit: {
    from: ['DRAFT', 'REVISION_REQUESTED'],
    to: 'VERIFIED',
  },
  takedown: {
    from: ['VERIFIED', 'FEATURED'],
    to: 'REJECTED',
  },
  reinstate: {
    from: ['REJECTED'],
    to: 'VERIFIED',
  },
  feature: {
    from: ['VERIFIED'],
    to: 'FEATURED',
  },
  unfeature: {
    from: ['FEATURED'],
    to: 'VERIFIED',
  },
  archive: {
    from: ['VERIFIED', 'FEATURED', 'REJECTED'],
    to: 'ARCHIVED',
  },
  restore: {
    from: ['ARCHIVED'],
    to: 'DRAFT', // This is dynamic based on history, handled in repository/service
  },
};

export function enforceTransition(currentStatus: ProofStatus, action: ProofAction) {
  const allowed = TRANSITIONS[action].from;
  if (!allowed.includes(currentStatus)) {
    throw new ConflictError('PROOF_INVALID_TRANSITION', { allowedFrom: allowed });
  }
}
