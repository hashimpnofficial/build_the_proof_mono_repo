import type { Actor } from '@/types/actor.js';
import type { Proof } from '@prisma/client';

export function canCreateProof(actor: Actor): boolean {
  return actor.platformRole === 'BUILDER';
}

export function canEditProof(actor: Actor, proof: Proof): boolean {
  if (actor.userId !== proof.ownerId) return false;
  // Published work remains editable by its owner.
  return (
    proof.status === 'DRAFT' ||
    proof.status === 'PUBLISHED' ||
    proof.status === 'FEATURED'
  );
}

export function canDeleteProof(actor: Actor, proof: Proof): boolean {
  if (actor.userId !== proof.ownerId) return false;
  // Can only delete if DRAFT
  return proof.status === 'DRAFT';
}

export function canReadProof(actor: Actor, proof: Proof): boolean {
  // For ticket 200, only the owner can read their own proofs via the CRUD endpoints.
  // Other roles (reviewers, public) will be added in subsequent tickets.
  return actor.userId === proof.ownerId;
}
