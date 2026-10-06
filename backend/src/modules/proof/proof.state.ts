import { ConflictError } from '@/lib/errors.js';
import type { ProofStatus } from '@prisma/client';
export type ProofAction = 'submit' | 'feature' | 'unfeature' | 'archive' | 'restore';
export const TRANSITIONS: Record<ProofAction, { from: ProofStatus[]; to: ProofStatus }> = {
 submit: {from:['DRAFT'],to:'PUBLISHED'},
 feature: {from:['PUBLISHED'],to:'FEATURED'},
 unfeature: {from:['FEATURED'],to:'PUBLISHED'},
 archive: {from:['DRAFT','PUBLISHED','FEATURED'],to:'ARCHIVED'},
 restore: {from:['ARCHIVED'],to:'DRAFT'},
};
export function enforceTransition(status: ProofStatus, action: ProofAction) {
 if (!TRANSITIONS[action].from.includes(status)) throw new ConflictError('PROOF_INVALID_TRANSITION',{allowedFrom:TRANSITIONS[action].from});
 return TRANSITIONS[action].to;
}
