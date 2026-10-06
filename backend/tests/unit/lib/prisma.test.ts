import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

describe('prisma singleton', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  it('exports a real PrismaClient instance', () => {
    expect(prisma).toBeInstanceOf(PrismaClient);
    expect(typeof prisma.$connect).toBe('function');
    expect(typeof prisma.$disconnect).toBe('function');
    expect(typeof prisma.$queryRaw).toBe('function');
    expect(typeof prisma.$transaction).toBe('function');
  });

  it('returns the identical instance across separate imports (one per process)', async () => {
    // Reset tests below load separate guarded clients; this test checks the
    // instance belonging to the current module cache.
    const { prisma: current } = await import('@/lib/prisma.js');
    const { prisma: prismaAgain } = await import('@/lib/prisma.js');
    expect(prismaAgain).toBe(current);
  });

  it('rejects hosted database URLs before constructing a test client', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://test:test@example.invalid/test');
    await expect(import('@/lib/prisma.js')).rejects.toThrow('disposable databases on loopback');
  });

  it('reports an invalid DATABASE_URL without echoing its value', async () => {
    vi.stubEnv('DATABASE_URL', 'invalid-secret-value');
    await expect(import('@/lib/prisma.js')).rejects.toThrow('DATABASE_URL must be a valid disposable test database URL');
  });
});
