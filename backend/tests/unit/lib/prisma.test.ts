import { describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

describe('prisma singleton', () => {
  it('exports a real PrismaClient instance', () => {
    expect(prisma).toBeInstanceOf(PrismaClient);
    expect(typeof prisma.$connect).toBe('function');
    expect(typeof prisma.$disconnect).toBe('function');
    expect(typeof prisma.$queryRaw).toBe('function');
    expect(typeof prisma.$transaction).toBe('function');
  });

  it('returns the identical instance across separate imports (one per process)', async () => {
    const { prisma: prismaAgain } = await import('@/lib/prisma.js');
    expect(prismaAgain).toBe(prisma);
  });
});
