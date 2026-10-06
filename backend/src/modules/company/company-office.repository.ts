import type { CompanyOffice, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export interface CreateOfficeData {
  companyId: string;
  label: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  region?: string;
  postalCode?: string;
  country: string;
  isPrimary?: boolean;
}

export function create(data: CreateOfficeData, tx: Tx = prisma): Promise<CompanyOffice> {
  return tx.companyOffice.create({ data });
}

export function findById(id: string, tx: Tx = prisma): Promise<CompanyOffice | null> {
  return tx.companyOffice.findUnique({ where: { id } });
}

export function findManyByCompanyId(companyId: string, tx: Tx = prisma): Promise<CompanyOffice[]> {
  return tx.companyOffice.findMany({
    where: { companyId },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
  });
}

export function countByCompanyId(companyId: string, tx: Tx = prisma): Promise<number> {
  return tx.companyOffice.count({ where: { companyId } });
}

// Lock the stable company row before replacing the primary office. Locking only
// the old office does not protect a newly inserted replacement from a racing
// transaction's snapshot. Call this with the same transaction as create/update.
export async function demotePrimary(companyId: string, tx: Tx = prisma): Promise<Prisma.BatchPayload> {
  await tx.$queryRaw`SELECT id FROM companies WHERE id = ${companyId} FOR UPDATE`;
  return tx.companyOffice.updateMany({
    where: { companyId, isPrimary: true },
    data: { isPrimary: false },
  });
}

export interface UpdateOfficeData {
  label?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
  isPrimary?: boolean;
}

export function update(id: string, data: UpdateOfficeData, tx: Tx = prisma): Promise<CompanyOffice> {
  return tx.companyOffice.update({ where: { id }, data });
}

export function remove(id: string, tx: Tx = prisma): Promise<CompanyOffice> {
  return tx.companyOffice.delete({ where: { id } });
}
