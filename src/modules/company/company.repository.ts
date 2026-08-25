import type { Company, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export interface CreateCompanyData {
  legalName: string;
  displayName: string;
  slug: string;
  description?: string;
  industry?: Company['industry'];
  sizeBand?: Company['sizeBand'];
  website?: string;
  foundedYear?: number;
}

export function create(data: CreateCompanyData, tx: Tx = prisma): Promise<Company> {
  return tx.company.create({ data });
}

export function addOwner(companyId: string, userId: string, tx: Tx = prisma) {
  return tx.companyMember.create({
    data: { companyId, userId, role: 'OWNER' },
  });
}

export function findById(id: string, tx: Tx = prisma): Promise<Company | null> {
  return tx.company.findUnique({ where: { id } });
}

export type CompanyWithMemberCount = Company & { _count: { members: number } };

export function findByIdWithActiveMemberCount(id: string, tx: Tx = prisma): Promise<CompanyWithMemberCount | null> {
  return tx.company.findUnique({
    where: { id },
    include: { _count: { select: { members: { where: { status: 'ACTIVE' } } } } },
  });
}

export interface ListCompaniesParams {
  companyIds: string[];
  cursor?: { createdAt: Date; id: string };
  limit: number;
}

export function findManyByIdWithActiveMemberCount(
  params: ListCompaniesParams,
  tx: Tx = prisma,
): Promise<CompanyWithMemberCount[]> {
  const { companyIds, cursor, limit } = params;
  return tx.company.findMany({
    where: {
      id: { in: companyIds },
      ...(cursor
        ? {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              { createdAt: cursor.createdAt, id: { lt: cursor.id } },
            ],
          }
        : {}),
    },
    include: { _count: { select: { members: { where: { status: 'ACTIVE' } } } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit,
  });
}

export interface UpdateCompanyData {
  legalName?: string;
  displayName?: string;
  slug?: string;
  description?: string;
  industry?: Company['industry'];
  sizeBand?: Company['sizeBand'];
  website?: string;
  foundedYear?: number;
  brandColor?: string;
  logoObjectId?: string;
  careerHeadline?: string;
  careerAbout?: string;
  isCareerPageLive?: boolean;
}

export function update(id: string, data: UpdateCompanyData, tx: Tx = prisma): Promise<Company> {
  return tx.company.update({ where: { id }, data });
}

export function remove(id: string, tx: Tx = prisma): Promise<Company> {
  return tx.company.delete({ where: { id } });
}

// Used to answer "does a logo replacement/deletion still leave this object
// referenced" — StorageObject has no FK back to Company, so this is the only
// direction the link can be queried.
export function findByLogoObjectId(objectId: string, tx: Tx = prisma): Promise<Company | null> {
  return tx.company.findFirst({ where: { logoObjectId: objectId } });
}
