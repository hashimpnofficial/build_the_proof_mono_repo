import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import * as repo from '@/modules/file/file.repository.js';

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
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "storage_objects", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
});

async function seedUser(email = 'uploader@example.com') {
  return prisma.user.create({ data: { email, displayName: 'Uploader' } });
}

describe('createStorageObject / findById', () => {
  it('honors an explicit id, so the caller can know the key before insert', async () => {
    const user = await seedUser();
    const explicitId = '9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b';
    const created = await repo.createStorageObject(
      {
        id: explicitId,
        key: 'proofs/proof-1/evidence/9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b.pdf',
        bucket: 'test-bucket',
        purpose: 'PROOF_EVIDENCE',
        originalName: 'report.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        uploadedById: user.id,
      },
      prisma,
    );
    expect(created.id).toBe(explicitId);
  });

  it('creates a PENDING object and finds it by id', async () => {
    const user = await seedUser();
    const created = await repo.createStorageObject(
      {
        key: 'proofs/proof-1/evidence/object-1.pdf',
        bucket: 'test-bucket',
        purpose: 'PROOF_EVIDENCE',
        originalName: 'report.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        uploadedById: user.id,
      },
      prisma,
    );
    expect(created.status).toBe('PENDING');

    const found = await repo.findById(created.id, prisma);
    expect(found?.key).toBe('proofs/proof-1/evidence/object-1.pdf');
  });

  it('findById returns null for an unknown id', async () => {
    expect(await repo.findById('00000000-0000-0000-0000-000000000000', prisma)).toBeNull();
  });

  it('rejects a duplicate key via the unique constraint', async () => {
    const user = await seedUser();
    const data = {
      key: 'proofs/proof-1/evidence/dup.pdf',
      bucket: 'test-bucket',
      purpose: 'PROOF_EVIDENCE' as const,
      originalName: 'report.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      uploadedById: user.id,
    };
    await repo.createStorageObject(data, prisma);
    await expect(repo.createStorageObject(data, prisma)).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('markReady / markFailed', () => {
  it('markReady sets status=READY, readyAt, and the confirmed mimeType/sizeBytes', async () => {
    const user = await seedUser();
    const created = await repo.createStorageObject(
      {
        key: 'proofs/proof-1/evidence/object-2.pdf',
        bucket: 'test-bucket',
        purpose: 'PROOF_EVIDENCE',
        originalName: 'report.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        uploadedById: user.id,
      },
      prisma,
    );

    const ready = await repo.markReady(created.id, { mimeType: 'application/pdf', sizeBytes: 999 }, prisma);
    expect(ready.status).toBe('READY');
    expect(ready.readyAt).not.toBeNull();
    expect(ready.sizeBytes).toBe(999);
  });

  it('markFailed sets status=FAILED', async () => {
    const user = await seedUser();
    const created = await repo.createStorageObject(
      {
        key: 'proofs/proof-1/evidence/object-3.pdf',
        bucket: 'test-bucket',
        purpose: 'PROOF_EVIDENCE',
        originalName: 'report.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        uploadedById: user.id,
      },
      prisma,
    );

    const failed = await repo.markFailed(created.id, prisma);
    expect(failed.status).toBe('FAILED');
  });
});

describe('deleteById', () => {
  it('deletes the row', async () => {
    const user = await seedUser();
    const created = await repo.createStorageObject(
      {
        key: 'proofs/proof-1/evidence/object-4.pdf',
        bucket: 'test-bucket',
        purpose: 'PROOF_EVIDENCE',
        originalName: 'report.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        uploadedById: user.id,
      },
      prisma,
    );

    await repo.deleteById(created.id, prisma);
    expect(await repo.findById(created.id, prisma)).toBeNull();
  });
});

describe('findPendingOlderThan', () => {
  it('returns only PENDING objects created before the cutoff', async () => {
    const user = await seedUser();
    const old = await repo.createStorageObject(
      {
        key: 'users/u1/avatar/old.png',
        bucket: 'test-bucket',
        purpose: 'AVATAR',
        originalName: 'old.png',
        mimeType: 'image/png',
        sizeBytes: 100,
        uploadedById: user.id,
      },
      prisma,
    );
    await prisma.storageObject.update({
      where: { id: old.id },
      data: { createdAt: new Date(Date.now() - 61 * 60 * 1000) },
    });

    const recent = await repo.createStorageObject(
      {
        key: 'users/u1/avatar/recent.png',
        bucket: 'test-bucket',
        purpose: 'AVATAR',
        originalName: 'recent.png',
        mimeType: 'image/png',
        sizeBytes: 100,
        uploadedById: user.id,
      },
      prisma,
    );

    const readyOld = await repo.createStorageObject(
      {
        key: 'users/u1/avatar/ready-old.png',
        bucket: 'test-bucket',
        purpose: 'AVATAR',
        originalName: 'ready-old.png',
        mimeType: 'image/png',
        sizeBytes: 100,
        uploadedById: user.id,
      },
      prisma,
    );
    await repo.markReady(readyOld.id, { mimeType: 'image/png', sizeBytes: 100 }, prisma);
    await prisma.storageObject.update({
      where: { id: readyOld.id },
      data: { createdAt: new Date(Date.now() - 61 * 60 * 1000) },
    });

    const cutoff = new Date(Date.now() - 60 * 60 * 1000);
    const pending = await repo.findPendingOlderThan(cutoff, 500, prisma);
    const ids = pending.map((o) => o.id);

    expect(ids).toContain(old.id);
    expect(ids).not.toContain(recent.id);
    expect(ids).not.toContain(readyOld.id); // READY, not PENDING — sweep must not touch it
  });
});
