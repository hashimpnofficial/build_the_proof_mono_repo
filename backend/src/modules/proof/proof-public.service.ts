import { createHash } from 'crypto';
import { NotFoundError, ForbiddenError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './proof-public.repository.js';
import type { ListPublicProofsQuery } from './proof-public.schema.js';
import { prisma } from '@/lib/prisma.js';

/**
 * Who counts as one viewer. A signed-in user is one viewer wherever they connect from; an anonymous
 * visitor is one per IP. The user agent is deliberately NOT part of the key: it is chosen by the
 * client, so including it let anyone become a new "viewer" by changing a header (BTP-QA-007).
 */
export function computeViewerHash(ip: string, _userAgent: string, userId: string | null): string {
  const salt = process.env.VIEW_HASH_SALT || 'default_salt';
  const data = userId ? userId : `${ip}-${salt}`;
  return createHash('sha256').update(data).digest('hex');
}

export async function listPublicProofs(query: ListPublicProofsQuery & {ownerUsername?:string}) {
  const proofs = await repo.listPublicProofs({
    q: query.q,
    ownerUsername: query.ownerUsername,
    skillCategorySlug: query.skillCategorySlug,
    skillSlugs: query.skillSlug,
    role: query.role,
    location: query.location,
    availability: query.availability,
    publishedAfter: query.publishedAfter,
    publishedBefore: query.publishedBefore,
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

  if (proof.visibility === 'PRIVATE' || proof.archivedAt || !['PUBLISHED','FEATURED'].includes(proof.status)) throw new NotFoundError('PROOF_NOT_FOUND');
  const owner=await prisma.user.findUnique({where:{id:proof.ownerId},include:{builderProfile:true}});
  if(owner?.status!=='ACTIVE'||owner.builderProfile?.visibility!=='PUBLIC')throw new NotFoundError('PROOF_NOT_FOUND');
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
