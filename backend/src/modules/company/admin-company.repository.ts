import type { Company, Industry, Prisma, PrismaClient, VerificationStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

const OWNER_SELECT = { id: true, displayName: true, email: true } as const;

export type CompanyWithAdminRelations = Company & {
  _count: { members: number };
  members: Array<{ user: { id: string; displayName: string; email: string } }>;
};

export type AdminCompanySort = 'createdAt' | 'displayName' | 'verifiedAt';

export interface AdminCompanyCursor {
  /** ISO string for the two date sorts, the raw value for displayName. */
  sortValue: string;
  id: string;
}

export interface ListAdminCompaniesParams {
  verificationStatus?: VerificationStatus[];
  isSuspended?: boolean;
  industry?: Industry;
  q?: string;
  sort: AdminCompanySort;
  order: 'asc' | 'desc';
  cursor?: AdminCompanyCursor;
  limit: number;
}

function searchFilter(q: string | undefined): Prisma.CompanyWhereInput {
  if (!q) return {};
  return {
    OR: [
      { displayName: { contains: q, mode: 'insensitive' } },
      { legalName: { contains: q, mode: 'insensitive' } },
    ],
  };
}

// Cursor comparison and orderBy depend on which column is sorted — kept as
// explicit per-field branches (rather than a dynamic `{ [sort]: ... }` key)
// so Prisma's generated input types stay fully checked, no casts.
function orderAndCursor(
  sort: AdminCompanySort,
  order: 'asc' | 'desc',
  cursor: AdminCompanyCursor | undefined,
): { orderBy: Prisma.CompanyOrderByWithRelationInput[]; where: Prisma.CompanyWhereInput } {
  if (sort === 'displayName') {
    const orderBy = [{ displayName: order }, { id: order }];
    if (!cursor) return { orderBy, where: {} };
    const cmp = order === 'desc' ? { lt: cursor.sortValue } : { gt: cursor.sortValue };
    const idCmp = order === 'desc' ? { id: { lt: cursor.id } } : { id: { gt: cursor.id } };
    return {
      orderBy,
      where: { OR: [{ displayName: cmp }, { displayName: cursor.sortValue, ...idCmp }] },
    };
  }

  const column = sort; // 'createdAt' | 'verifiedAt'
  const orderBy = [{ [column]: order }, { id: order }];
  if (!cursor) return { orderBy, where: {} };
  const date = new Date(cursor.sortValue);
  const cmp = order === 'desc' ? { lt: date } : { gt: date };
  const idCmp = order === 'desc' ? { id: { lt: cursor.id } } : { id: { gt: cursor.id } };
  return {
    orderBy,
    where: { OR: [{ [column]: cmp }, { [column]: date, ...idCmp }] },
  };
}

export function findManyForAdmin(params: ListAdminCompaniesParams, tx: Tx = prisma): Promise<CompanyWithAdminRelations[]> {
  const { orderBy, where: cursorWhere } = orderAndCursor(params.sort, params.order, params.cursor);

  return tx.company.findMany({
    where: {
      ...(params.verificationStatus ? { verificationStatus: { in: params.verificationStatus } } : {}),
      ...(params.isSuspended !== undefined ? { isSuspended: params.isSuspended } : {}),
      ...(params.industry ? { industry: params.industry } : {}),
      ...searchFilter(params.q),
      ...cursorWhere,
    },
    include: {
      _count: { select: { members: { where: { status: 'ACTIVE' } } } },
      members: {
        where: { role: 'OWNER', status: 'ACTIVE' },
        take: 1,
        include: { user: { select: OWNER_SELECT } },
      },
    },
    orderBy,
    take: params.limit,
  });
}
