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

// Pictures made from proof files (picture-job.ts): the pages of a document, and one small picture for cards.
export type PictureKind = 'pages' | 'card';

/** The next proof document without pages: fewest tries first, so a bad file never holds up the others, then the newest. */
export function nextWithoutPages(mimeTypes: string[], skip: string[]): Promise<StorageObject | null> {
  return prisma.storageObject.findFirst({
    where: { purpose: 'PROOF_EVIDENCE', status: 'READY', previewStatus: null, mimeType: { in: mimeTypes }, id: { notIn: skip } },
    orderBy: [{ previewAttempts: 'asc' }, { readyAt: 'desc' }],
  });
}

/** The next proof file without a card picture, in the same order. A document needs its pages first. */
export function nextWithoutCard(mimeTypes: string[], skip: string[]): Promise<StorageObject | null> {
  return prisma.storageObject.findFirst({
    where: { purpose: { in: ['PROOF_EVIDENCE', 'PROOF_COVER'] }, status: 'READY', cardStatus: null, OR: [{ mimeType: { in: mimeTypes } }, { previewStatus: 'READY' }], id: { notIn: skip } },
    orderBy: [{ cardAttempts: 'asc' }, { readyAt: 'desc' }],
  });
}

// updateMany, because the file may be deleted at any point during the work.
export async function countAttempt(kind: PictureKind, id: string, by: 1 | -1): Promise<void> {
  await prisma.storageObject.updateMany({ where: { id }, data: kind === 'card' ? { cardAttempts: { increment: by } } : { previewAttempts: { increment: by } } });
}

/** False when the document is gone. */
export async function finishPages(id: string, preview: { pageCount: number; pages: PageShape[] }): Promise<boolean> {
  const { count } = await prisma.storageObject.updateMany({
    where: { id, status: 'READY' },
    data: { previewStatus: 'READY', previewPageCount: preview.pageCount, previewPages: preview.pages as unknown as Prisma.InputJsonValue },
  });
  return count > 0;
}

/** False when the file is gone. */
export async function finishCard(id: string): Promise<boolean> {
  return (await prisma.storageObject.updateMany({ where: { id, status: 'READY' }, data: { cardStatus: 'READY' } })).count > 0;
}

export async function failPicture(kind: PictureKind, id: string): Promise<void> {
  await prisma.storageObject.updateMany({ where: { id }, data: kind === 'card' ? { cardStatus: 'FAILED' } : { previewStatus: 'FAILED' } });
}

/** Files whose last try never reported back, for example because the API stopped in the middle. */
export async function failSpentPictures(attempts: number): Promise<void> {
  await prisma.storageObject.updateMany({ where: { previewStatus: null, previewAttempts: { gte: attempts } }, data: { previewStatus: 'FAILED' } });
  await prisma.storageObject.updateMany({ where: { cardStatus: null, cardAttempts: { gte: attempts } }, data: { cardStatus: 'FAILED' } });
}
