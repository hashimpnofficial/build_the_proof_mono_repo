import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { MinioContainer, type StartedMinioContainer } from '@testcontainers/minio';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';

let db: TestDatabase;
let minio: StartedMinioContainer;
let prisma: PrismaClient;
let companyService: Awaited<ReturnType<typeof buildCompanyService>>;
// Dynamically imported in beforeAll, after DATABASE_URL is set — a static top-level
// import would construct lib/prisma.js's singleton before the test container exists.
let companyRepo: typeof import('@/modules/company/company.repository.js');

const BUCKET = 'test-bucket';

async function buildCompanyService() {
  const { createS3Driver } = await import('@/lib/storage/s3.driver.js');
  const { createFileService } = await import('@/modules/file/file.service.js');
  const { createCompanyService } = await import('@/modules/company/company.service.js');

  const endpoint = `http://${minio.getHost()}:${minio.getPort()}`;
  const setupClient = new S3Client({
    endpoint,
    region: 'us-east-1',
    forcePathStyle: true,
    credentials: { accessKeyId: minio.getUsername(), secretAccessKey: minio.getPassword() },
  });
  await setupClient.send(new CreateBucketCommand({ Bucket: BUCKET }));

  const storage = createS3Driver({
    endpoint,
    region: 'us-east-1',
    bucket: BUCKET,
    accessKeyId: minio.getUsername(),
    secretAccessKey: minio.getPassword(),
    forcePathStyle: true,
  });

  const fileService = createFileService({
    storage,
    bucket: BUCKET,
    publicUrlTtlSeconds: 3600,
    privateUrlTtlSeconds: 300,
  });

  return createCompanyService({ fileService });
}

beforeAll(async () => {
  [db, minio] = await Promise.all([startTestDatabase(), new MinioContainer().start()]);
  process.env.DATABASE_URL = db.databaseUrl;
  prisma = db.prisma;
  companyRepo = await import('@/modules/company/company.repository.js');
  companyService = await buildCompanyService();
}, 180_000);

afterAll(async () => {
  await stopTestDatabase(db);
  await minio.stop();
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "storage_objects", "company_members", "companies", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
});

async function seedUser(email: string) {
  return prisma.user.create({ data: { email, displayName: 'Test User' } });
}

async function seedCompany(slug: string) {
  const company = await companyRepo.create({ legalName: `${slug} Inc`, displayName: slug, slug }, prisma);
  return company;
}

function anActor(userId: string) {
  return { userId, platformRole: 'BUILDER', memberships: [] } as Parameters<
    typeof companyService.createLogoUploadUrl
  >[2];
}

// image-size and file-type both derive everything they need (signature + IHDR
// width/height) from the first 33 bytes — no real compressed pixel data required.
function fakePng(width: number, height: number): Buffer {
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

async function uploadBytes(
  companyId: string,
  actorUserId: string,
  bytes: Buffer,
  overrides: Partial<{ mimeType: string; sizeBytes: number }> = {},
) {
  const presigned = await companyService.createLogoUploadUrl(
    companyId,
    { filename: 'logo.png', mimeType: overrides.mimeType ?? 'image/png', sizeBytes: overrides.sizeBytes ?? bytes.length },
    anActor(actorUserId),
  );
  const res = await fetch(presigned.uploadUrl, {
    method: 'PUT',
    headers: presigned.requiredHeaders,
    body: bytes,
  });
  if (!res.ok) throw new Error(`PUT failed: ${res.status}`);
  return presigned.objectId;
}

describe('company logo upload end to end (real MinIO + real Postgres)', () => {
  it('AC-1: upload-url returns a presigned upload for the COMPANY_LOGO purpose', async () => {
    const owner = await seedUser('owner1@example.com');
    const company = await seedCompany('orbit-logo-1');
    await companyRepo.addOwner(company.id, owner.id, prisma);

    const presigned = await companyService.createLogoUploadUrl(
      company.id,
      { filename: 'logo.png', mimeType: 'image/png', sizeBytes: 2048 },
      anActor(owner.id),
    );

    expect(typeof presigned.objectId).toBe('string');
    expect(typeof presigned.uploadUrl).toBe('string');
  });

  it('a logo meeting the 128x128 minimum completes successfully and is linked to the company', async () => {
    const owner = await seedUser('owner2@example.com');
    const company = await seedCompany('orbit-logo-2');
    await companyRepo.addOwner(company.id, owner.id, prisma);

    const png = fakePng(200, 200);
    const objectId = await uploadBytes(company.id, owner.id, png);

    const result = await companyService.completeLogoUpload(company.id, objectId, anActor(owner.id));

    expect(result.company.logoObjectId).toBe(objectId);
    expect(typeof result.logoUrl).toBe('string');

    const row = await prisma.storageObject.findUnique({ where: { id: objectId } });
    expect(row?.status).toBe('READY');
  });

  it('AC-4: a logo declared over 2MB is rejected with FILE_TOO_LARGE before any bytes move', async () => {
    const owner = await seedUser('owner3@example.com');
    const company = await seedCompany('orbit-logo-3');
    await companyRepo.addOwner(company.id, owner.id, prisma);

    await expect(
      companyService.createLogoUploadUrl(
        company.id,
        { filename: 'logo.png', mimeType: 'image/png', sizeBytes: 3 * 1024 * 1024 },
        anActor(owner.id),
      ),
    ).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
  });

  it('AC-4 (ticket 101): a logo below the 128x128 minimum is rejected with IMAGE_TOO_SMALL, and marked FAILED', async () => {
    const owner = await seedUser('owner4@example.com');
    const company = await seedCompany('orbit-logo-4');
    await companyRepo.addOwner(company.id, owner.id, prisma);

    const tinyPng = fakePng(64, 64);
    const objectId = await uploadBytes(company.id, owner.id, tinyPng);

    await expect(companyService.completeLogoUpload(company.id, objectId, anActor(owner.id))).rejects.toMatchObject({
      code: 'IMAGE_TOO_SMALL',
    });

    const row = await prisma.storageObject.findUnique({ where: { id: objectId } });
    expect(row?.status).toBe('FAILED');
    const reloaded = await companyRepo.findById(company.id, prisma);
    expect(reloaded?.logoObjectId).toBeNull();
  });

  it('AC-3: replacing a logo deletes the previous StorageObject only after the new one is READY', async () => {
    const owner = await seedUser('owner5@example.com');
    const company = await seedCompany('orbit-logo-5');
    await companyRepo.addOwner(company.id, owner.id, prisma);

    const firstObjectId = await uploadBytes(company.id, owner.id, fakePng(200, 200));
    const first = await companyService.completeLogoUpload(company.id, firstObjectId, anActor(owner.id));
    expect(first.company.logoObjectId).toBe(firstObjectId);
    expect(await prisma.storageObject.findUnique({ where: { id: firstObjectId } })).not.toBeNull();

    const secondObjectId = await uploadBytes(company.id, owner.id, fakePng(300, 300));
    const second = await companyService.completeLogoUpload(company.id, secondObjectId, anActor(owner.id));

    expect(second.company.logoObjectId).toBe(secondObjectId);
    expect(await prisma.storageObject.findUnique({ where: { id: firstObjectId } })).toBeNull();
    const secondRow = await prisma.storageObject.findUnique({ where: { id: secondObjectId } });
    expect(secondRow?.status).toBe('READY');
  });

  it('a failed replacement attempt (too small) leaves the existing logo untouched', async () => {
    const owner = await seedUser('owner6@example.com');
    const company = await seedCompany('orbit-logo-6');
    await companyRepo.addOwner(company.id, owner.id, prisma);

    const firstObjectId = await uploadBytes(company.id, owner.id, fakePng(200, 200));
    await companyService.completeLogoUpload(company.id, firstObjectId, anActor(owner.id));

    const tooSmallObjectId = await uploadBytes(company.id, owner.id, fakePng(50, 50));
    await expect(
      companyService.completeLogoUpload(company.id, tooSmallObjectId, anActor(owner.id)),
    ).rejects.toMatchObject({ code: 'IMAGE_TOO_SMALL' });

    const reloaded = await companyRepo.findById(company.id, prisma);
    expect(reloaded?.logoObjectId).toBe(firstObjectId);
    expect(await prisma.storageObject.findUnique({ where: { id: firstObjectId } })).not.toBeNull();
  });
});
