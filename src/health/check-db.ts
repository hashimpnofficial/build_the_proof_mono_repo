import type { PrismaClient } from '@prisma/client';
import type { CheckDb } from '@/health/health.routes.js';

export function createPrismaCheckDb(prisma: PrismaClient): CheckDb {
  return async () => {
    await prisma.$queryRaw`SELECT 1`;
  };
}
