import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import type { ProofTemplateRepository } from '@/modules/proof-template/proof-template.repository.js';

let db: TestDatabase;
let prisma: PrismaClient;
let proofTemplateRepository: ProofTemplateRepository;

beforeAll(async () => {
  db = await startTestDatabase();
  // proofTemplateRepository is a plain singleton bound to the global
  // @/lib/prisma.js client (no injectable tx, unlike every other repository
  // in this codebase). @prisma/client resolves DATABASE_URL at construction
  // time, so a static top-level import would already be bound to whatever
  // was in the environment at process start — the DATABASE_URL env var has
  // to be set *before* the module (and its PrismaClient singleton) is first
  // loaded, which means a dynamic import here, same as every other
  // integration test file that touches a global-singleton-backed module.
  process.env.DATABASE_URL = db.databaseUrl;
  ({ proofTemplateRepository } = await import('@/modules/proof-template/proof-template.repository.js'));
  prisma = db.prisma;
}, 120_000);

afterAll(async () => {
  await stopTestDatabase(db);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "proof_templates" RESTART IDENTITY CASCADE;');
});

describe('ProofTemplateRepository', () => {
  it('AC-1: getActiveTemplates returns only active templates, ordered by orderIndex', async () => {
    await prisma.proofTemplate.createMany({
      data: [
        {
          slug: 'test-2',
          name: 'Test 2',
          description: 'Desc 2',
          prompts: [{ field: 'f', prompt: 'p', hint: 'h' }],
          evidenceChecklist: ['check1'],
          orderIndex: 2,
        },
        {
          slug: 'test-1',
          name: 'Test 1',
          description: 'Desc 1',
          prompts: [{ field: 'f', prompt: 'p', hint: 'h' }],
          evidenceChecklist: ['check1'],
          orderIndex: 1,
        },
        {
          slug: 'inactive',
          name: 'Inactive',
          description: 'Inactive',
          prompts: [],
          evidenceChecklist: [],
          orderIndex: 0,
          isActive: false,
        }
      ]
    });

    const activeTemplates = await proofTemplateRepository.getActiveTemplates();
    
    expect(activeTemplates).toHaveLength(2); // Inactive is excluded
    expect(activeTemplates[0]?.slug).toBe('test-1'); // Order index 1 comes first
    expect(activeTemplates[1]?.slug).toBe('test-2');
  });
});
