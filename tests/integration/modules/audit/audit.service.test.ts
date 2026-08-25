import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import * as service from '@/modules/audit/audit.service.js';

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
  return prisma.user.create({ data: { email, displayName: 'Original Name' } });
}

describe('record — transaction participation', () => {
  it('AC-1: a change and record() sharing one transaction that succeeds leaves exactly one audit row', async () => {
    const user = await seedUser();

    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { displayName: 'Updated Name' } });
      await service.record(
        { actorId: user.id, action: 'user.updated', entityType: 'User', entityId: user.id },
        tx,
      );
    });

    const rows = await prisma.auditLog.findMany({ where: { entityId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.action).toBe('user.updated');

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.displayName).toBe('Updated Name');
  });

  it('AC-2: a later step in the same transaction throwing rolls back the change AND the audit entry', async () => {
    const user = await seedUser();

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { displayName: 'Should Not Persist' } });
        await service.record(
          { actorId: user.id, action: 'user.updated', entityType: 'User', entityId: user.id },
          tx,
        );
        throw new Error('simulated failure after the audit call');
      }),
    ).rejects.toThrow('simulated failure');

    const rows = await prisma.auditLog.findMany({ where: { entityId: user.id } });
    expect(rows).toHaveLength(0);

    const unchanged = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(unchanged.displayName).toBe('Original Name');
  });
});
