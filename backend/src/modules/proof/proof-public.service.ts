import { createHash } from 'crypto';
import { NotFoundError, ForbiddenError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './proof-public.repository.js';
import type { ListPublicProofsQuery } from './proof-public.schema.js';
import { prisma } from '@/lib/prisma.js';

function computeViewerHash(ip: string, userAgent: string, userId: string | null): string {
  const salt = process.env.VIEW_HASH_SALT || 'default_salt';
  const data = userId ? userId : `${ip}-${userAgent}-${salt}`;
  return createHash('sha256').update(data).digest('hex');
}

export async function listPublicProofs(query: ListPublicProofsQuery) {
  const proofs = await repo.listPublicProofs({
    q: query.q,
    skillCategorySlug: query.skillCategorySlug,
    skillSlugs: query.skillSlug,
    verifiedAfter: query.verifiedAfter,
    verifiedBefore: query.verifiedBefore,
    limit: query.limit,
    cursorId: query.cursor,
    sort: query.sort,
  });

  const hasMore = proofs.length > query.limit;
  const items = hasMore ? proofs.slice(0, query.limit) : proofs;
  
  let nextCursor: string | undefined;
  if (hasMore) {
    nextCursor = items[items.length - 1]!.id;
  }

  return { items, hasMore, nextCursor };
}

export async function getPublicProofBySlug(slug: string) {
  const proof = await repo.findPublicProofBySlug(slug);
  if (!proof) {
    throw new NotFoundError('PROOF_NOT_FOUND');
  }
  return proof;
}

export async function recordView(slug: string, ip: string, userAgent: string, actor: Actor | null) {
  const proof = await repo.findPublicProofBySlug(slug);
  if (!proof) {
    throw new NotFoundError('PROOF_NOT_FOUND');
  }

  // Owner views are excluded
  if (actor && actor.userId === proof.ownerId) {
    return { success: true, ignored: true };
  }

  const viewerHash = computeViewerHash(ip, userAgent, actor?.userId ?? null);
  await repo.recordView(proof.id, viewerHash);
  
  return { success: true };
}

export async function saveProof(actor: Actor, id: string) {
  const proof = await prisma.proof.findUnique({ where: { id } });
  if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');

  if (proof.ownerId === actor.userId) {
    throw new ForbiddenError('CANNOT_SAVE_OWN_PROOF');
  }

  await repo.saveProof(id, actor.userId);
  return { success: true };
}

export async function unsaveProof(actor: Actor, id: string) {
  await repo.unsaveProof(id, actor.userId);
  return { success: true };
}
