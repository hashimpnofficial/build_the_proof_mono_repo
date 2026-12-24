import type { Prisma, PrismaClient, StorageObject, StoragePurpose } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import type { PageShape } from '@/lib/document-pages.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export function createStorageObject(
  data: {
    id?: string;
    key: string;
    bucket: string;
    purpose: StoragePurpose;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedById: string;
  },
  tx: Tx = prisma,
): Promise<StorageObject> {
  return tx.storageObject.create({ data });
}

export function findById(id: string, tx: Tx = prisma): Promise<StorageObject | null> {
  return tx.storageObject.findUnique({ where: { id } });
}

export function findByIds(ids: string[]): Promise<StorageObject[]> {
  return prisma.storageObject.findMany({where: {id: {in: ids}}});
}

export function markReady(
  id: string,
  data: { mimeType: string; sizeBytes: number; checksum?: string | null },
  tx: Tx = prisma,
): Promise<StorageObject> {
  return tx.storageObject.update({
    where: { id },
    data: {
      status: 'READY',
      readyAt: new Date(),
      mimeType: data.mimeType,
      sizeBytes: data.sizeBytes,
      checksum: data.checksum ?? null,
    },
  });
}

export function markFailed(id: string, tx: Tx = prisma): Promise<StorageObject> {
  return tx.storageObject.update({ where: { id }, data: { status: 'FAILED' } });
}

export function deleteById(id: string, tx: Tx = prisma): Promise<StorageObject> {
  return tx.storageObject.delete({ where: { id } });
}

export function findPendingOlderThan(cutoff: Date, limit = 500, tx: Tx = prisma): Promise<StorageObject[]> {
  return tx.storageObject.findMany({
    where: { status: {in:['PENDING','FAILED']}, createdAt: { lt: cutoff } },
    take: limit,
  });
}

// Page pictures of documents (document-preview.ts).

/** The next proof document without pages: fewest tries first, so a bad file never holds up the others, then the newest. */
export function nextWithoutPreview(mimeTypes: string[], skip: string[]): Promise<StorageObject | null> {
  return prisma.storageObject.findFirst({
    where: { purpose: 'PROOF_EVIDENCE', status: 'READY', previewStatus: null, mimeType: { in: mimeTypes }, id: { notIn: skip } },
    orderBy: [{ previewAttempts: 'asc' }, { readyAt: 'desc' }],
  });
}

// updateMany, because the document may be deleted at any point during the work.
export async function startPreview(id: string): Promise<void> {
  await prisma.storageObject.updateMany({ where: { id }, data: { previewAttempts: { increment: 1 } } });
}

export async function releasePreview(id: string): Promise<void> {
  await prisma.storageObject.updateMany({ where: { id }, data: { previewAttempts: { decrement: 1 } } });
}

/** False when the document is gone. */
export async function finishPreview(id: string, preview: { pageCount: number; pages: PageShape[] }): Promise<boolean> {
  const { count } = await prisma.storageObject.updateMany({
    where: { id, status: 'READY' },
    data: { previewStatus: 'READY', previewPageCount: preview.pageCount, previewPages: preview.pages as unknown as Prisma.InputJsonValue },
  });
  return count > 0;
}

export async function failPreview(id: string): Promise<void> {
  await prisma.storageObject.updateMany({ where: { id }, data: { previewStatus: 'FAILED' } });
}

/** Documents whose last try never reported back, for example because the API stopped in the middle. */
export async function failSpentPreviews(attempts: number): Promise<void> {
  await prisma.storageObject.updateMany({ where: { previewStatus: null, previewAttempts: { gte: attempts } }, data: { previewStatus: 'FAILED' } });
}
