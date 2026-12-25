import { describe, expect, it } from 'vitest';
import type { StorageObject } from '@prisma/client';
import { toFileUrlDto, toPresignedUploadDto, toStorageObjectDto } from '@/modules/file/file.mapper.js';
import type { PresignedUpload } from '@/lib/storage/storage.service.js';

function aStorageObject(overrides: Partial<StorageObject> = {}): StorageObject {
  return {
    id: 'object-1',
    key: 'proofs/proof-1/evidence/object-1.pdf',
    bucket: 'build-the-proof',
    purpose: 'PROOF_EVIDENCE',
    status: 'READY',
    originalName: 'campaign-case-study.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 6710886,
    checksum: null,
    uploadedById: 'user-1',
    createdAt: new Date('2026-08-06T10:30:00.000Z'),
    readyAt: new Date('2026-08-06T10:32:00.000Z'),
    previewStatus: null,
    previewAttempts: 0,
    previewPageCount: null,
    previewPages: null, cardStatus: null, cardAttempts: 0,
    ...overrides,
  };
}

describe('toFileUrlDto', () => {
  it('exposes exactly the agreed key set', () => {
    const dto = toFileUrlDto(aStorageObject(), 'https://s3.example.com/signed', new Date());
    expect(Object.keys(dto).sort()).toEqual(['url', 'expiresAt', 'originalName', 'mimeType', 'sizeBytes'].sort());
  });

  it('AC-5: never exposes the raw storage key, bucket, or uploadedById', () => {
    const dto = toFileUrlDto(aStorageObject(), 'https://s3.example.com/signed', new Date());
    const raw = JSON.stringify(dto);
    expect(raw).not.toContain('proofs/proof-1/evidence');
    expect(raw).not.toContain('build-the-proof');
    expect('key' in dto).toBe(false);
    expect('bucket' in dto).toBe(false);
    expect('uploadedById' in dto).toBe(false);
  });
});

describe('toStorageObjectDto', () => {
  it('exposes exactly the agreed key set', () => {
    const dto = toStorageObjectDto(aStorageObject());
    expect(Object.keys(dto).sort()).toEqual(
      ['objectId', 'originalName', 'mimeType', 'sizeBytes', 'readyAt'].sort(),
    );
  });

  it('AC-5: never exposes the raw storage key', () => {
    const dto = toStorageObjectDto(aStorageObject());
    expect('key' in dto).toBe(false);
    expect(JSON.stringify(dto)).not.toContain('proofs/proof-1/evidence');
  });
});

describe('toPresignedUploadDto', () => {
  it('exposes exactly the agreed key set, matching api/files.md response shape', () => {
    const presigned: PresignedUpload = {
      objectId: 'object-1',
      key: 'proofs/proof-1/evidence/object-1.pdf',
      uploadUrl: 'https://s3.example.com/presigned-put',
      expiresAt: new Date(),
      requiredHeaders: { 'Content-Type': 'application/pdf' },
    };
    const dto = toPresignedUploadDto(presigned);
    expect(Object.keys(dto).sort()).toEqual(
      ['objectId', 'uploadUrl', 'expiresAt', 'requiredHeaders'].sort(),
    );
  });

  it('AC-5: never exposes the raw storage key', () => {
    const presigned: PresignedUpload = {
      objectId: 'object-1',
      key: 'proofs/proof-1/evidence/object-1.pdf',
      uploadUrl: 'https://s3.example.com/presigned-put',
      expiresAt: new Date(),
      requiredHeaders: { 'Content-Type': 'application/pdf' },
    };
    const dto = toPresignedUploadDto(presigned);
    expect('key' in dto).toBe(false);
  });
});
