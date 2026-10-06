import type { Prisma, PrismaClient, StorageObject, StoragePurpose } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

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
