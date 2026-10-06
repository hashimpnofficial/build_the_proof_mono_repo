import { ValidationError, NotFoundError, ForbiddenError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './company-verification.repository.js';
import * as companyRepo from './company.repository.js';
import * as officeRepo from './company-office.repository.js';
import { prisma } from '@/lib/prisma.js';
import { canManageCompany } from './company.policy.js';
import type { createFileService } from '@/modules/file/file.service.js';

type FileService = ReturnType<typeof createFileService>;

function assertAdmin(actor: Actor) {
  if (actor.platformRole !== 'ADMIN') throw new ForbiddenError('MUST_BE_ADMIN');
}

// The upload-a-document half of the verification flow — submitVerification
// (below) requires at least one, but until this pair existed nothing could
// ever create one (company-verification.repository.ts's addDocument had no
// caller at all). Mirrors company.service.ts's logo upload pattern exactly.
export async function createDocumentUploadUrl(
  actor: Actor,
  companyId: string,
  input: { filename: string; mimeType: string; sizeBytes: number },
  fileService: Pick<FileService, 'createUpload'>,
) {
  if (!canManageCompany(actor, companyId)) throw new ForbiddenError('COMPANY_FORBIDDEN');
  const company = await companyRepo.findById(companyId);
  if (!company) throw new NotFoundError('COMPANY_NOT_FOUND');

  return fileService.createUpload({
    purpose: 'VERIFICATION_DOC',
    entityId: companyId,
    filename: input.filename,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    uploadedById: actor.userId,
  });
}

export async function completeDocumentUpload(
  actor: Actor,
  companyId: string,
  objectId: string,
  label: string | undefined,
  fileService: Pick<FileService, 'completeUpload'>,
) {
  if (!canManageCompany(actor, companyId)) throw new ForbiddenError('COMPANY_FORBIDDEN');
  const company = await companyRepo.findById(companyId);
  if (!company) throw new NotFoundError('COMPANY_NOT_FOUND');

  await fileService.completeUpload(objectId, actor);
  return repo.addDocument(companyId, objectId, label);
}

export async function submitVerification(actor: Actor, companyId: string) {
  if (!canManageCompany(actor, companyId)) throw new ForbiddenError('COMPANY_FORBIDDEN');
  
  const company = await companyRepo.findById(companyId);
  if (!company) throw new NotFoundError('COMPANY_NOT_FOUND');
  
  if (company.verificationStatus === 'PENDING' || company.verificationStatus === 'VERIFIED') {
    throw new ValidationError('COMPANY_VERIFICATION_NOT_SUBMITTABLE');
  }

  const unmet: string[] = [];
  if (!company.legalName) unmet.push('legalName');
  if (!company.website) unmet.push('website');

  const offices = await officeRepo.countByCompanyId(companyId);
  if (offices === 0) unmet.push('office');

  const documents = await repo.countDocuments(companyId);
  if (documents === 0) unmet.push('document');

  if (unmet.length > 0) {
    throw new ValidationError('COMPANY_VERIFICATION_INCOMPLETE', { unmet });
  }

  await repo.updateStatus(companyId, { verificationStatus: 'PENDING' });
  return { success: true };
}

export async function approveCompany(actor: Actor, companyId: string) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const updated = await repo.updateStatus(companyId, {
      verificationStatus: 'VERIFIED',
      verifiedAt: new Date(),
    }, tx);

    await tx.auditLog.create({
      data: {
        actorId: actor.userId,
        action: 'company.verification.approved',
        entityType: 'Company',
        entityId: companyId,
      }
    });
    return updated;
  });
}

export async function rejectCompany(actor: Actor, companyId: string, reason: string) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const updated = await repo.updateStatus(companyId, {
      verificationStatus: 'REJECTED',
      verificationReason: reason,
    }, tx);

    await tx.auditLog.create({
      data: {
        actorId: actor.userId,
        action: 'company.verification.rejected',
        entityType: 'Company',
        entityId: companyId,
        metadata: { reason }
      }
    });
    return updated;
  });
}

export async function suspendCompany(actor: Actor, companyId: string, reason: string) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const updated = await repo.updateStatus(companyId, {
      isSuspended: true,
      suspendedAt: new Date(),
      suspensionReason: reason,
    }, tx);

    await tx.auditLog.create({
      data: {
        actorId: actor.userId,
        action: 'company.suspended',
        entityType: 'Company',
        entityId: companyId,
        metadata: { reason }
      }
    });
    return updated;
  });
}

export async function reinstateCompany(actor: Actor, companyId: string) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const updated = await repo.updateStatus(companyId, {
      isSuspended: false,
      suspendedAt: null,
      suspensionReason: null,
    }, tx);

    await tx.auditLog.create({
      data: {
        actorId: actor.userId,
        action: 'company.reinstated',
        entityType: 'Company',
        entityId: companyId,
      }
    });
    return updated;
  });
}

export async function getVerificationStatus(actor: Actor, companyId: string) {
  if (!canManageCompany(actor, companyId)) throw new ForbiddenError('COMPANY_FORBIDDEN');
  
  const company = await companyRepo.findById(companyId);
  if (!company) throw new NotFoundError('COMPANY_NOT_FOUND');
  
  const documents = await repo.findDocuments(companyId);

  return {
    verificationStatus: company.verificationStatus,
    verificationReason: company.verificationReason,
    verifiedAt: company.verifiedAt,
    isSuspended: company.isSuspended,
    suspendedAt: company.suspendedAt,
    suspensionReason: company.suspensionReason,
    documents
  };
}
