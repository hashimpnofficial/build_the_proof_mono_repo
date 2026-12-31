import { ConflictError, NotFoundError, ForbiddenError, ValidationError, isUniqueConstraintOn } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import type { Prisma, ProofStatus } from '@prisma/client';
import * as repo from './proof.repository.js';
import * as policy from './proof.policy.js';
import { blockObjectIds, placedFiles } from '@/lib/content-blocks.js';
import { slugify } from '@/lib/slug.js';
import { logger } from '@/lib/logger.js';
import { prisma } from '@/lib/prisma.js';
import type { createFileService } from '@/modules/file/file.service.js';
import { enforceTransition } from './proof.state.js';
import { validateSkillIds } from '@/modules/skill/skill.service.js';

import { contentBlock, type CreateProofInput } from './proof.schema.js';

type FileService = ReturnType<typeof createFileService>;

/** What viewers see when the builder gave no title. */
const UNTITLED = 'Untitled proof';

export async function getAttachableProof(proofId: string, ownerId: string, tx: Prisma.TransactionClient = prisma) {
  await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${proofId} FOR SHARE`;
  const proof = await repo.findById(proofId, tx);
  if (!proof || proof.ownerId !== ownerId) throw new NotFoundError('PROOF_NOT_FOUND');
  if (proof.status === 'ARCHIVED') throw new ValidationError('PROOF_NOT_ATTACHABLE');
  // Companies receive a snapshot, so it must meet the same bar as a publishable proof. Without this
  // a half-finished draft that could never be published could still be sent out (BTP-QA-050).
  try {
    assertPublishable(proof);
  } catch (error) {
    if (error instanceof ValidationError && error.code === 'PROOF_INCOMPLETE') throw new ValidationError('PROOF_NOT_ATTACHABLE', error.details);
    throw error;
  }
  const cover = proof.files.find(f => f.objectId && f.objectId === proof.coverObjectId && f.object?.status === 'READY')?.objectId ?? null;
  const files = placedFiles(proof.contentBlocks, proof.files, proof.coverObjectId).filter(f => f.kind === 'LINK' || f.object?.status === 'READY');
  const title = proof.title.trim() || UNTITLED;
  const snapshot = {
    title, summary: proof.summary, description: proof.description,
    roleTitle: proof.roleTitle, challenge: proof.challenge, contribution: proof.contribution,
    outcome: proof.outcome, approach: proof.approach, solution: proof.solution,
    keyOutcomes: proof.keyOutcomes, methods: proof.methods, tools: proof.tools,
    proofType: proof.proofType, clientType: proof.clientType,
    clientName: proof.showClientName ? proof.clientName : null, durationText: proof.durationText,
    contentBlocks: proof.contentBlocks, coverObjectId: cover, skills: proof.skills.map(s => ({ id:s.skill.id, name:s.skill.name })),
    files: files.map(f => ({ id:f.id,kind:f.kind,label:f.label,description:f.description,presentation:f.presentation,sortOrder:f.sortOrder,mimeType:f.object?.mimeType??null,filename:f.object?.originalName??null,url:f.url,objectId:f.objectId })),
  } satisfies Prisma.InputJsonObject;
  return { proofId: proof.id, snapshotTitle: title, snapshotSummary: proof.summary,
    snapshotSlug: proof.slug, snapshotPublishedAt: proof.publishedAt, snapshot,
    evidenceObjectIds: [...new Set([...files.map(f => f.objectId), cover])].filter(id => id !== null), consentedAt: new Date() };
}

const hasText = (value: unknown) => typeof value === 'string' && value.trim() !== '';

/** Whether a block shows something: words, a link, or files that have all finished uploading. */
function blockHasWork(value: Prisma.JsonValue, readyIds: Set<string | null>): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (hasText(value.value) || hasText(value.heading)) return true;
  if ((value.type === 'video' || value.type === 'link') && hasText(value.url)) return true;
  const ids = blockObjectIds(value);
  return ids.length > 0 && ids.every(id => readyIds.has(id));
}

export function assertPublishable(proof: NonNullable<Awaited<ReturnType<typeof repo.findById>>>) {
  const failures: string[] = [];

  // A title, summary and category help people find a proof, but none of them is needed to publish.
  if (!proof.skills || proof.skills.length === 0) failures.push('At least one skill is required');
  // A LINK item is always "ready" once created; a FILE item is only ready
  // once its underlying storage object has cleared magic-byte inspection —
  // a PENDING/FAILED upload must not satisfy the gate.
  // A cover is a picture of the work, so it does not count as the work itself.
  const readyEvidenceCount = (proof.files || []).filter(
    (f) => f.kind === 'LINK' || (f.object?.status === 'READY' && f.objectId !== proof.coverObjectId),
  ).length;
  const readyIds = new Set((proof.files || []).filter(f => f.object?.status === 'READY').map(f => f.objectId));
  const contentBlocksCount = Array.isArray(proof.contentBlocks) ? proof.contentBlocks.filter(block => blockHasWork(block, readyIds)).length : 0;

  if (readyEvidenceCount === 0 && contentBlocksCount === 0) failures.push('At least one ready evidence item or content block is required');

  if (failures.length > 0) {
    throw new ValidationError('PROOF_INCOMPLETE', { failures });
  }

}

export function createProofService(deps: { fileService: FileService }) {
  type CreateProofData = CreateProofInput;
  type UpdateProofData = Partial<CreateProofData>;

  type EvidenceUploadData = {
    filename: string;
    mimeType: string;
    sizeBytes: number;
  };

  type ProofListFilters = {
    status?: ProofStatus | ProofStatus[] | undefined;
    limit?: number;
    cursor?: string | undefined;
  };

  async function validateBlocks(blocks: unknown, proofId: string | null, actor: Actor) {
    if (!Array.isArray(blocks)) return;
    for (const value of blocks) {
      const block = contentBlock.parse(value);
      if (block.type === 'video' && Boolean(block.url) === Boolean(block.objectId)) {
        throw new ValidationError('VALIDATION_FAILED', { reason: 'A video block needs either a link or an uploaded video, not both.' });
      }
      for (const objectId of blockObjectIds(block)) {
        const object = await prisma.storageObject.findFirst({where:{id:objectId,purpose:'PROOF_EVIDENCE',status:'READY',uploadedById:actor.userId,proofFiles:{some:{proofId:proofId ?? ''}}}});
        if (!object || !proofId || !object.key.includes(`/${proofId}/`)) throw new ValidationError('EVIDENCE_NOT_FOUND');
        // Images go in image and grid blocks, videos in video blocks, and everything else in file blocks.
        const kind = object.mimeType.startsWith('image/') ? 'image' : object.mimeType.startsWith('video/') ? 'video' : 'file';
        if (kind !== (block.type === 'grid' ? 'image' : block.type)) throw new ValidationError('EVIDENCE_NOT_FOUND');
      }
    }
  }

  async function createProof(actor: Actor, data: CreateProofData) {
    if (!policy.canCreateProof(actor)) {
      throw new ForbiddenError('CANNOT_CREATE_PROOF');
    }

    if (data.skillCategoryId) {
      const category = await prisma.skillCategory.findUnique({ where: { id: data.skillCategoryId } });
      if (!category?.isActive) throw new ValidationError('INVALID_SKILL_CATEGORY');
    }

    if (data.templateId) {
      const template = await prisma.proofTemplate.findUnique({ where: { id: data.templateId } });
      if (!template || !template.isActive) throw new ValidationError('INVALID_PROOF_TEMPLATE');
    }

    await validateSkillIds(data.skillIds);
    await validateBlocks(data.contentBlocks, null, actor);
    // A file belongs to a saved proof, so a new one cannot have a cover yet.
    if (data.coverObjectId) throw new ValidationError('EVIDENCE_NOT_FOUND');

    let attempts = 0;
    const maxAttempts = 3;
    let slug = slugify(data.title || 'untitled-proof');

    while (attempts < maxAttempts) {
      try {
        return await repo.create({
          proofType: data.proofType,
          clientType: data.clientType,
          clientName: data.clientName,
          showClientName: data.showClientName,
          durationText: data.durationText,
          approach: data.approach,
          solution: data.solution,
          keyOutcomes: data.keyOutcomes,
          methods: data.methods,
          visibility: data.visibility,
          ownerId: actor.userId,
          slug,
          title: data.title,
          summary: data.summary,
          description: data.description,
          skillCategoryId: data.skillCategoryId,
          skillIds: data.skillIds,
          templateId: data.templateId,
          roleTitle: data.roleTitle,
          challenge: data.challenge,
          contribution: data.contribution,
          outcome: data.outcome,
          timelineStart: data.timelineStart ? new Date(data.timelineStart) : undefined,
          timelineEnd: data.timelineEnd ? new Date(data.timelineEnd) : undefined,
          tools: data.tools,
          contentBlocks: data.contentBlocks,
        });
      } catch (e: unknown) {
        if (isUniqueConstraintOn(e, 'slug')) {
          attempts++;
          slug = `${slugify(data.title || 'untitled-proof')}-${Math.floor(Math.random() * 10000)}`;
          continue;
        }
        throw e;
      }
    }
    
    throw new ConflictError('FAILED_TO_GENERATE_UNIQUE_SLUG');
  }

  // Ownership is checked before state: a non-owner gets 404 (the proof doesn't
  // exist "to them"), never 403 — 403 would confirm the proof exists (AC-8).
  // Edit/delete grant no ADMIN bypass here — canEditProof/canDeleteProof don't
  // either, so this only rules out the case canEditProof can't distinguish
  // (non-owner) from the case it can (owner, wrong state).
  function assertOwnerOrNotFound(actor: Actor, proof: { ownerId: string }) {
    if (proof.ownerId !== actor.userId) {
      throw new NotFoundError('PROOF_NOT_FOUND');
    }
  }

  async function updateProof(actor: Actor, id: string, data: UpdateProofData) {
    return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${id} FOR UPDATE`;
    const proof = await repo.findById(id,tx);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    assertOwnerOrNotFound(actor, proof);

    if (!policy.canEditProof(actor, proof)) {
      throw new ConflictError('PROOF_NOT_EDITABLE', { currentStatus: proof.status });
    }

    if (data.skillCategoryId) {
      const category = await prisma.skillCategory.findUnique({ where: { id: data.skillCategoryId } });
      if (!category?.isActive) throw new ValidationError('INVALID_SKILL_CATEGORY');
    }
    if (data.skillIds) {
      await validateSkillIds(data.skillIds);
    }

    await validateBlocks(data.contentBlocks, id, actor);
    if (data.coverObjectId && !proof.files.some(f => f.objectId === data.coverObjectId && f.object?.status === 'READY' && f.object.mimeType.startsWith('image/'))) throw new ValidationError('EVIDENCE_NOT_FOUND');
    const isLive = proof.status === 'PUBLISHED' || proof.status === 'FEATURED';
    const updated = await repo.update(id, {
      ...data,
      ...(isLive && data.title !== undefined && !data.title.trim() ? { title: UNTITLED } : {}),
      timelineStart: data.timelineStart ? new Date(data.timelineStart) : undefined,
      timelineEnd: data.timelineEnd ? new Date(data.timelineEnd) : undefined,
    },tx);
    if (updated.status === "PUBLISHED" || updated.status === "FEATURED") assertPublishable(updated);
    return updated;
    });
  }

  async function deleteProof(actor: Actor, id: string) {
    const objectIds = await prisma.$transaction(async tx => {
      // Sending a proof to a company takes a share lock, so its copy is saved before the proof goes.
      await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${id} FOR UPDATE`;
      const proof = await repo.findById(id, tx);
      if (!proof || !policy.canDeleteProof(actor, proof)) throw new NotFoundError('PROOF_NOT_FOUND');
      await repo.deleteProof(id, tx);
      return new Set(proof.files.map(f => f.objectId).filter(objectId => objectId !== null));
    });

    // After the commit (BR-100). A file that a company's copy still shows is in use, so it stays.
    for (const objectId of objectIds) {
      try {
        await deps.fileService.deleteObject(objectId, actor);
      } catch (err) {
        if (!(err instanceof ConflictError && err.code === 'FILE_IN_USE')) logger.warn({ err, objectId, proofId: id }, 'could not remove a file of a deleted proof');
      }
    }
  }

  async function getProof(actor: Actor, id: string) {
    const proof = await repo.findById(id);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    if (!policy.canReadProof(actor, proof)) {
      throw new NotFoundError('PROOF_NOT_FOUND');
    }

    return proof;
  }

  async function listProofs(actor: Actor, filters: ProofListFilters) {
    return repo.list(actor.userId, { ...filters, limit: filters.limit ?? 50 });
  }

  async function createEvidenceUploadUrl(actor: Actor, proofId: string, data: EvidenceUploadData) {
    const proof = await repo.findById(proofId);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    assertOwnerOrNotFound(actor, proof);
    if (!policy.canEditProof(actor, proof)) throw new ConflictError('PROOF_NOT_EDITABLE');

    const count = await repo.countEvidence(proofId);
    if (count >= 20) throw new ValidationError('PROOF_EVIDENCE_LIMIT_REACHED');

    const currentBytes = await repo.sumStorageBytes(proofId);
    if (currentBytes + data.sizeBytes > 100 * 1024 * 1024) { // 100MB
      throw new ValidationError('PROOF_STORAGE_QUOTA_EXCEEDED');
    }

    return deps.fileService.createUpload({
      purpose: 'PROOF_EVIDENCE',
      entityId: proofId,
      filename: data.filename,
      mimeType: data.mimeType,
      sizeBytes: data.sizeBytes,
      uploadedById: actor.userId,
    });
  }

  async function completeEvidenceUpload(actor: Actor, proofId: string, objectId: string, label?: string, metadata:{description?:string;presentation?:string}={}) {
    const proof = await repo.findById(proofId);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    assertOwnerOrNotFound(actor, proof);
    if (!policy.canEditProof(actor, proof)) throw new ConflictError('PROOF_NOT_EDITABLE');

    await deps.fileService.completeUpload(objectId, actor, { expectedPurpose: 'PROOF_EVIDENCE', entityId: proofId });
    return prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${proofId} FOR UPDATE`;
      const current=await repo.findById(proofId,tx);
      if (!current || current.ownerId!==actor.userId) throw new NotFoundError('PROOF_NOT_FOUND');
      if (!policy.canEditProof(actor,current)) throw new ConflictError('PROOF_NOT_EDITABLE');
      const existing=current.files.find(f=>f.objectId===objectId);
      if(existing)return existing;
      if(current.files.length>=20)throw new ValidationError('PROOF_EVIDENCE_LIMIT_REACHED');
      const object=await tx.storageObject.findUniqueOrThrow({where:{id:objectId}});
      const bytes=current.files.reduce((total,f)=>total+(f.object?.sizeBytes??0),0);
      if(bytes+object.sizeBytes>100*1024*1024)throw new ValidationError('PROOF_STORAGE_QUOTA_EXCEEDED');
      return repo.addFileEvidence(proofId,objectId,label,tx,metadata);
    });
  }

  async function addEvidenceLink(actor: Actor, proofId: string, url: string, label?: string, metadata:{description?:string;presentation?:string}={}) {
    return prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${proofId} FOR UPDATE`;
      const proof=await repo.findById(proofId,tx);
      if(!proof||proof.ownerId!==actor.userId)throw new NotFoundError('PROOF_NOT_FOUND');
      if(!policy.canEditProof(actor,proof))throw new ConflictError('PROOF_NOT_EDITABLE');
      if(proof.files.length>=20)throw new ValidationError('PROOF_EVIDENCE_LIMIT_REACHED');
      return repo.addLinkEvidence(proofId,url,label,tx,metadata);
    });
  }

  async function removeEvidence(actor: Actor, proofId: string, fileId: string) {
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${proofId} FOR UPDATE`;
      const proof=await repo.findById(proofId,tx);
      if (!proof || proof.ownerId!==actor.userId) throw new NotFoundError('PROOF_NOT_FOUND');
      if (!policy.canEditProof(actor,proof)) throw new ConflictError('PROOF_NOT_EDITABLE');
      const file=proof.files.find(f=>f.id===fileId);
      if (!file) throw new NotFoundError('EVIDENCE_NOT_FOUND');
      if (file.objectId && Array.isArray(proof.contentBlocks) && proof.contentBlocks.some(b=>blockObjectIds(b).includes(file.objectId!))) throw new ValidationError('PROOF_INCOMPLETE',{reason:'Remove the block that shows this file before removing the file.'});
      await tx.proofFile.delete({where:{id:fileId}});
      if(file.objectId&&file.objectId===proof.coverObjectId)await tx.proof.update({where:{id:proofId},data:{coverObjectId:null}});
      if(proof.status==='PUBLISHED'||proof.status==='FEATURED')assertPublishable({...proof,files:proof.files.filter(f=>f.id!==fileId)});
      // Detached objects are retained for immutable application snapshots.
      // Storage cleanup must check all live and snapshot references first.
    });
  }

  async function reorderEvidence(actor: Actor, proofId: string, fileIds: string[]) {
    return prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${proofId} FOR UPDATE`;
      const proof = await repo.findById(proofId, tx);
      if (!proof || proof.ownerId !== actor.userId) throw new NotFoundError('PROOF_NOT_FOUND');
      if (!policy.canEditProof(actor, proof)) throw new ConflictError('PROOF_NOT_EDITABLE');
      if (proof.files.length !== fileIds.length || new Set(fileIds).size !== fileIds.length || fileIds.some(id => !proof.files.some(f => f.id === id))) throw new ValidationError('EVIDENCE_LIST_LENGTH_MISMATCH');
      return repo.reorderEvidence(proofId, fileIds, tx);
    });
  }

  async function updateEvidence(actor: Actor, proofId: string, fileId: string, metadata: {label?:string;description?:string;presentation?:string}) {
    return prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${proofId} FOR UPDATE`;
      const proof=await repo.findById(proofId,tx);
      if(!proof||proof.ownerId!==actor.userId||!proof.files.some(f=>f.id===fileId))throw new NotFoundError('EVIDENCE_NOT_FOUND');
      if(!policy.canEditProof(actor,proof))throw new ConflictError('PROOF_NOT_EDITABLE');
      return tx.proofFile.update({where:{id:fileId,proofId},data:metadata});
    });
  }

  async function submitProof(actor: Actor, proofId: string) {
    return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${proofId} FOR UPDATE`;
    const proof = await repo.findById(proofId,tx);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    
    // Ownership check (canEditProof already verifies ownership and draft state, 
    // but we use state transitions strictly below so we just check ownership here)
    if (proof.ownerId !== actor.userId) {
      throw new ForbiddenError('CANNOT_SUBMIT_PROOF');
    }

    enforceTransition(proof.status, 'submit');

    assertPublishable(proof);
    if (!proof.title.trim()) await repo.update(proofId, { title: UNTITLED }, tx);

    return repo.submitProof(proofId, actor.userId,tx);
    });
  }

  return {
    createProof,
    updateProof,
    deleteProof,
    getProof,
    listProofs,
    getAttachableProof,
    createEvidenceUploadUrl,
    completeEvidenceUpload,
    addEvidenceLink,
    removeEvidence,
    reorderEvidence,
    updateEvidence,
    submitProof,
  };
}
