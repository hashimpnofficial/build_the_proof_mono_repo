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

// Conditional UPDATE, not a read-then-write: under concurrent "set as primary"
// requests this serializes naturally via Postgres row locking — the second
// transaction blocks on this statement until the first commits, then re-evaluates
// its WHERE clause against the now-current state (architecture/technical-design.md §8).
export function demotePrimary(companyId: string, tx: Tx = prisma): Promise<Prisma.BatchPayload> {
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
