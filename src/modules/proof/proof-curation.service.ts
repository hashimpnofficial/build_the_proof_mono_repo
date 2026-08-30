import { NotFoundError, ValidationError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './proof-curation.repository.js';
import { enforceTransition } from './proof.state.js';
import { findById } from './proof.repository.js';

type CurationAction = 'feature' | 'unfeature' | 'archive' | 'restore';

async function enforceOwnershipAndState(id: string, actor: Actor, action: CurationAction) {
  const proof = await findById(id);
  if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
  // Non-owner (and non-admin) gets 404, not 403 — a 403 would confirm the
  // proof exists (AC-9, same discipline as proof.service.ts's AC-8).
  if (proof.ownerId !== actor.userId && actor.platformRole !== 'ADMIN') {
    throw new NotFoundError('PROOF_NOT_FOUND');
  }

  const toStatus = enforceTransition(proof.status, action);
  return { proof, toStatus };
}

export async function featureProof(actor: Actor, id: string) {
  const { proof } = await enforceOwnershipAndState(id, actor, 'feature');
  const updated = await repo.featureProof(id, proof.ownerId, actor.userId);
  
  if (!updated) {
    throw new ValidationError('PROOF_FEATURE_LIMIT_EXCEEDED');
  }
  return updated;
}

export async function unfeatureProof(actor: Actor, id: string) {
  await enforceOwnershipAndState(id, actor, 'unfeature');
  return repo.unfeatureProof(id, actor.userId);
}

export async function archiveProof(actor: Actor, id: string) {
  await enforceOwnershipAndState(id, actor, 'archive');
  return repo.archiveProof(id, actor.userId);
}

export async function restoreProof(actor: Actor, id: string) {
  const { proof } = await enforceOwnershipAndState(id, actor, 'restore');
  return repo.restoreProof(id, proof.ownerId, actor.userId);
}

export async function getHistory(actor: Actor, id: string) {
  const proof = await findById(id);
  if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
  if (proof.ownerId !== actor.userId && actor.platformRole !== 'ADMIN') {
    throw new NotFoundError('PROOF_NOT_FOUND');
  }
  return repo.getHistory(id);
}
