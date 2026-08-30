import { ConflictError, NotFoundError, ForbiddenError, ValidationError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import type { Prisma, ProofStatus } from '@prisma/client';
import * as repo from './proof.repository.js';
import * as policy from './proof.policy.js';
import { slugify } from '@/lib/slug.js';
import { prisma } from '@/lib/prisma.js';
import type { createFileService } from '@/modules/file/file.service.js';
import { enforceTransition } from './proof.state.js';
import { validateSkillIds } from '@/modules/skill/skill.service.js';

type FileService = ReturnType<typeof createFileService>;

export interface AttachableProof {
  id: string;
  title: string;
  summary: string;
  slug: string;
  verifiedAt: Date;
}

// Standalone (not part of the DI factory below) since it needs no fileService
// dependency — this is the single seam application.service.ts calls across
// module boundaries (AD-09), so it stays a plain importable function.
export async function getAttachableProof(proofId: string, ownerId: string): Promise<AttachableProof> {
  const proof = await repo.findById(proofId);

  if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
  if (proof.ownerId !== ownerId) throw new ForbiddenError('PROOF_NOT_OWNED_BY_APPLICANT');

  if (proof.status !== 'VERIFIED' && proof.status !== 'FEATURED') {
    throw new ValidationError('PROOF_NOT_ATTACHABLE');
  }

  return {
    id: proof.id,
    title: proof.title,
    summary: proof.summary,
    slug: proof.slug,
    verifiedAt: proof.verifiedAt || new Date(),
  };
}

export function createProofService(deps: { fileService: FileService }) {
  type CreateProofData = {
    title: string;
    summary: string;
    description: string;
    skillCategoryId: string;
    skillIds: string[];
    templateId?: string;
    roleTitle?: string;
    challenge?: string;
    contribution?: string;
    outcome?: string;
    timelineStart?: string;
    timelineEnd?: string;
    tools?: string[];
    contentBlocks?: Prisma.InputJsonValue;
  };

  type UpdateProofData = Partial<Omit<CreateProofData, 'skillCategoryId'>> & { skillIds?: string[] };

  type EvidenceUploadData = {
    filename: string;
    mimeType: string;
    sizeBytes: number;
  };

  type ProofListFilters = {
    status?: ProofStatus | ProofStatus[];
    limit?: number;
    cursor?: string;
  };

  async function createProof(actor: Actor, data: CreateProofData) {
    if (!policy.canCreateProof(actor)) {
      throw new ForbiddenError('CANNOT_CREATE_PROOF');
    }

    const category = await prisma.skillCategory.findUnique({ where: { id: data.skillCategoryId } });
    if (!category || !category.isActive) throw new ValidationError('INVALID_SKILL_CATEGORY');

    if (data.templateId) {
      const template = await prisma.proofTemplate.findUnique({ where: { id: data.templateId } });
      if (!template || !template.isActive) throw new ValidationError('INVALID_PROOF_TEMPLATE');
    }

    await validateSkillIds(data.skillIds);

    let attempts = 0;
    const maxAttempts = 3;
    let slug = slugify(data.title);

    while (attempts < maxAttempts) {
      try {
        return await repo.create({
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
        if (
          typeof e === 'object' && e !== null &&
          (e as { code?: string; meta?: { target?: string[] } }).code === 'P2002' &&
          (e as { meta?: { target?: string[] } }).meta?.target?.includes('slug')
        ) {
          attempts++;
          slug = `${slugify(data.title)}-${Math.floor(Math.random() * 10000)}`;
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
  // either, so this only rules out the case the policy functions can't yet
  // distinguish (non-owner) from the case they can (owner, wrong state).
  function assertOwnerOrNotFound(actor: Actor, proof: { ownerId: string }) {
    if (proof.ownerId !== actor.userId) {
      throw new NotFoundError('PROOF_NOT_FOUND');
    }
  }

  async function updateProof(actor: Actor, id: string, data: UpdateProofData) {
    const proof = await repo.findById(id);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    assertOwnerOrNotFound(actor, proof);

    if (!policy.canEditProof(actor, proof)) {
      throw new ConflictError('PROOF_NOT_EDITABLE', { currentStatus: proof.status });
    }

    if (data.skillIds) {
      await validateSkillIds(data.skillIds);
    }

    return repo.update(id, {
      ...data,
      timelineStart: data.timelineStart ? new Date(data.timelineStart) : undefined,
      timelineEnd: data.timelineEnd ? new Date(data.timelineEnd) : undefined,
    });
  }

  async function deleteProof(actor: Actor, id: string) {
    const proof = await repo.findById(id);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    assertOwnerOrNotFound(actor, proof);

    if (!policy.canDeleteProof(actor, proof)) {
      throw new ConflictError('PROOF_DELETE_NOT_ALLOWED', { alternative: 'archive' });
    }

    await repo.deleteProof(id);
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

  async function completeEvidenceUpload(actor: Actor, proofId: string, objectId: string, label?: string) {
    const proof = await repo.findById(proofId);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    if (!policy.canEditProof(actor, proof)) throw new ConflictError('PROOF_NOT_EDITABLE');

    await deps.fileService.completeUpload(objectId, actor);
    return repo.addFileEvidence(proofId, objectId, label);
  }

  async function addEvidenceLink(actor: Actor, proofId: string, url: string, label?: string) {
    const proof = await repo.findById(proofId);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    if (!policy.canEditProof(actor, proof)) throw new ConflictError('PROOF_NOT_EDITABLE');

    const count = await repo.countEvidence(proofId);
    if (count >= 20) throw new ValidationError('PROOF_EVIDENCE_LIMIT_REACHED');

    return repo.addLinkEvidence(proofId, url, label);
  }

  async function removeEvidence(actor: Actor, proofId: string, fileId: string) {
    const proof = await repo.findById(proofId);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    if (!policy.canEditProof(actor, proof)) throw new ConflictError('PROOF_NOT_EDITABLE');

    const file = await repo.findEvidenceById(proofId, fileId);
    if (!file) throw new NotFoundError('EVIDENCE_NOT_FOUND');

    await repo.deleteEvidence(fileId);
    
    if (file.kind === 'FILE' && file.objectId) {
      await deps.fileService.deleteObject(file.objectId, actor);
    }
  }

  async function reorderEvidence(actor: Actor, proofId: string, fileIds: string[]) {
    const proof = await repo.findById(proofId);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    if (!policy.canEditProof(actor, proof)) throw new ConflictError('PROOF_NOT_EDITABLE');

    // Validation to ensure full list provided
    const count = await repo.countEvidence(proofId);
    if (count !== fileIds.length) {
      throw new ValidationError('EVIDENCE_LIST_LENGTH_MISMATCH');
    }

    return repo.reorderEvidence(proofId, fileIds);
  }

  async function submitProof(actor: Actor, proofId: string) {
    const proof = await repo.findById(proofId);
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    
    // Ownership check (canEditProof already verifies ownership and draft state, 
    // but we use state transitions strictly below so we just check ownership here)
    if (proof.ownerId !== actor.userId) {
      throw new ForbiddenError('CANNOT_SUBMIT_PROOF');
    }

    enforceTransition(proof.status, 'submit');

    const failures: string[] = [];

    if (!proof.title || proof.title.length < 5) failures.push('Title must be at least 5 characters');
    if (!proof.summary || proof.summary.length < 10) failures.push('Summary must be at least 10 characters');
    if (!proof.description || proof.description.length < 50) failures.push('Description must be at least 50 characters');
    if (!proof.skillCategoryId) failures.push('Skill category is required');
    if (!proof.skills || proof.skills.length === 0) failures.push('At least one skill is required');
    // A LINK item is always "ready" once created; a FILE item is only ready
    // once its underlying storage object has cleared magic-byte inspection —
    // a PENDING/FAILED upload must not satisfy the gate.
    const readyEvidenceCount = (proof.files || []).filter(
      (f) => f.kind === 'LINK' || f.object?.status === 'READY',
    ).length;
    const contentBlocksCount = Array.isArray(proof.contentBlocks) ? proof.contentBlocks.length : 0;

    if (readyEvidenceCount === 0 && contentBlocksCount === 0) failures.push('At least one ready evidence item or content block is required');

    if (failures.length > 0) {
      throw new ValidationError('PROOF_INCOMPLETE', { failures });
    }

    return repo.submitProof(proofId, actor.userId);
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
    submitProof,
  };
}
