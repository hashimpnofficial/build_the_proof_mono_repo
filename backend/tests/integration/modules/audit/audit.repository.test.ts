import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import * as repo from '@/modules/audit/audit.repository.js';

let db: TestDatabase;
let prisma: PrismaClient;

beforeAll(async () => {
  db = await startTestDatabase();
  prisma = db.prisma;
}, 120_000);

afterAll(async () => {
  await stopTestDatabase(db);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "audit_logs", "users" RESTART IDENTITY CASCADE;');
});

async function seedUser(email = 'actor@example.com') {
  return prisma.user.create({ data: { email, displayName: 'Actor' } });
}

describe('createEntry', () => {
  it('creates a row with the given fields', async () => {
    const user = await seedUser();
    const entry = await repo.createEntry(
      {
        actorId: user.id,
        action: 'company.verification.approved',
        entityType: 'Company',
        entityId: 'company-1',
        before: { status: 'PENDING' },
        after: { status: 'PUBLISHED' },
        metadata: { reason: 'docs checked' },
      },
      prisma,
    );

    expect(entry.actorId).toBe(user.id);
    expect(entry.action).toBe('company.verification.approved');
    expect(entry.entityType).toBe('Company');
    expect(entry.entityId).toBe('company-1');
    expect(entry.before).toEqual({ status: 'PENDING' });
    expect(entry.after).toEqual({ status: 'PUBLISHED' });
    expect(entry.metadata).toEqual({ reason: 'docs checked' });
  });

  it('accepts a null actorId (system-initiated action)', async () => {
    const entry = await repo.createEntry(
      { actorId: null, action: 'proof.orphan.swept', entityType: 'StorageObject', entityId: 'obj-1' },
      prisma,
    );
    expect(entry.actorId).toBeNull();
  });

  it('leaves before/after/metadata null when omitted', async () => {
    const entry = await repo.createEntry(
      { actorId: null, action: 'x.y', entityType: 'X', entityId: 'x-1' },
      prisma,
    );
    expect(entry.before).toBeNull();
    expect(entry.after).toBeNull();
    expect(entry.metadata).toBeNull();
  });
});

describe('findEntries', () => {
  it('filters by entityType and entityId', async () => {
    const user = await seedUser();
    await repo.createEntry(
      { actorId: user.id, action: 'company.updated', entityType: 'Company', entityId: 'company-1' },
      prisma,
    );
    await repo.createEntry(
      { actorId: user.id, action: 'proof.updated', entityType: 'Proof', entityId: 'proof-1' },
      prisma,
    );

    const entries = await repo.findEntries({ entityType: 'Company', entityId: 'company-1', limit: 20 }, prisma);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.entityType).toBe('Company');
  });

  it('orders newest-first (createdAt desc, id desc tiebreak)', async () => {
    const user = await seedUser();
    const first = await repo.createEntry(
      { actorId: user.id, action: 'x.first', entityType: 'X', entityId: 'x-1' },
      prisma,
    );
    await prisma.auditLog.update({ where: { id: first.id }, data: { createdAt: new Date('2026-01-01T00:00:00Z') } });

    const second = await repo.createEntry(
      { actorId: user.id, action: 'x.second', entityType: 'X', entityId: 'x-1' },
      prisma,
    );
    await prisma.auditLog.update({ where: { id: second.id }, data: { createdAt: new Date('2026-01-02T00:00:00Z') } });

    const entries = await repo.findEntries({ entityType: 'X', entityId: 'x-1', limit: 20 }, prisma);
    expect(entries.map((e) => e.id)).toEqual([second.id, first.id]);
  });

  it('keyset-paginates via cursor without repeating or skipping rows', async () => {
    const user = await seedUser();
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const entry = await repo.createEntry(
        { actorId: user.id, action: `x.step${i}`, entityType: 'X', entityId: 'x-1' },
        prisma,
      );
      await prisma.auditLog.update({
        where: { id: entry.id },
        data: { createdAt: new Date(Date.UTC(2026, 0, 1 + i)) },
      });
      ids.push(entry.id);
    }
    // Newest-first expected order: reverse of insertion.
    const expectedOrder = [...ids].reverse();

    const firstPage = await repo.findEntries({ entityType: 'X', entityId: 'x-1', limit: 2 }, prisma);
    expect(firstPage.map((e) => e.id)).toEqual(expectedOrder.slice(0, 2));

    const last = firstPage[firstPage.length - 1]!;
    const secondPage = await repo.findEntries(
      { entityType: 'X', entityId: 'x-1', limit: 2, cursor: { createdAt: last.createdAt, id: last.id } },
      prisma,
    );
    expect(secondPage.map((e) => e.id)).toEqual(expectedOrder.slice(2, 4));
  });

  it('with no entityType/entityId filter, returns entries across all entities', async () => {
    const user = await seedUser();
    await repo.createEntry({ actorId: user.id, action: 'a.b', entityType: 'A', entityId: 'a-1' }, prisma);
    await repo.createEntry({ actorId: user.id, action: 'c.d', entityType: 'C', entityId: 'c-1' }, prisma);

    const entries = await repo.findEntries({ limit: 20 }, prisma);
    expect(entries).toHaveLength(2);
  });
});

describe('actorId SetNull on user deletion (AC-3)', () => {
  it('nulls actorId but leaves the entry otherwise intact when the actor is deleted', async () => {
    const user = await seedUser();
    const entry = await repo.createEntry(
      { actorId: user.id, action: 'company.verification.approved', entityType: 'Company', entityId: 'company-1' },
      prisma,
    );

    await prisma.user.delete({ where: { id: user.id } });

    const found = await prisma.auditLog.findUniqueOrThrow({ where: { id: entry.id } });
    expect(found.actorId).toBeNull();
    expect(found.action).toBe('company.verification.approved');
    expect(found.entityType).toBe('Company');
    expect(found.entityId).toBe('company-1');
  });
});
