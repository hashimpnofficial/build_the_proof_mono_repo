import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StorageObject } from '@prisma/client';

vi.mock('@/modules/file/file.repository.js', () => ({
  createStorageObject: vi.fn(),
  findById: vi.fn(),
  markReady: vi.fn(),
  markFailed: vi.fn(),
  deleteById: vi.fn(),
  findPendingOlderThan: vi.fn(),
}));

const repo = await import('@/modules/file/file.repository.js');
const { createFileService } = await import('@/modules/file/file.service.js');

function aStorageObject(overrides: Partial<StorageObject> = {}): StorageObject {
  return {
    id: 'object-1',
    key: 'proofs/proof-1/evidence/object-1.pdf',
    bucket: 'test-bucket',
    purpose: 'PROOF_EVIDENCE',
    status: 'PENDING',
    originalName: 'report.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1024,
    checksum: null,
    uploadedById: 'user-1',
    createdAt: new Date(),
    readyAt: null,
    previewStatus: null,
    previewAttempts: 0,
    previewPageCount: null,
    previewPages: null, cardStatus: null, cardAttempts: 0,
    ...overrides,
  };
}

function fakeStorage(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    createPresignedUpload: vi.fn().mockResolvedValue({
      objectId: 'object-1',
      key: 'proofs/proof-1/evidence/object-1.pdf',
      uploadUrl: 'https://storage.example.com/presigned',
      expiresAt: new Date(),
      requiredHeaders: { 'Content-Type': 'application/pdf' },
    }),
    createSignedReadUrl: vi.fn().mockResolvedValue('https://storage.example.com/signed-read'),
    head: vi.fn().mockResolvedValue({ contentLength: 1024, contentType: 'application/pdf', etag: 'x' }),
    readRange: vi.fn().mockResolvedValue(Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')),
    read: vi.fn(),
    write: vi.fn(),
    delete: vi.fn().mockResolvedValue(undefined),
    deletePrefix: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

const PDF_BYTES = Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj\n');
const EXE_BYTES = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);

// A structurally-minimal PNG: image-size and file-type both derive everything
// they need (signature + IHDR width/height) from the first 33 bytes — no real
// compressed pixel data required.
function fakePng(width: number, height: number): Buffer {
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

// An ISO-BMFF "ftyp" box is all file-type reads to name an MP4/MOV; the brand decides which.
function fakeFtyp(brand: string): Buffer {
  const buf = Buffer.alloc(32);
  buf.writeUInt32BE(32, 0);
  buf.write('ftyp', 4, 'ascii');
  buf.write(brand, 8, 'ascii');
  buf.write(brand, 16, 'ascii');
  return buf;
}

function baseDeps(storageOverrides: Record<string, unknown> = {}) {
  return {
    storage: fakeStorage(storageOverrides),
    bucket: 'test-bucket',
    publicUrlTtlSeconds: 3600,
    privateUrlTtlSeconds: 300,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createUpload', () => {
  it('AC-1: rejects a disallowed MIME type with FILE_TYPE_NOT_ALLOWED, before touching the repository', async () => {
    const service = createFileService(baseDeps());
    await expect(
      service.createUpload({
        purpose: 'PROOF_EVIDENCE',
        entityId: 'proof-1',
        filename: 'malware.exe',
        mimeType: 'application/x-msdownload',
        sizeBytes: 1000,
        uploadedById: 'user-1',
      }),
    ).rejects.toMatchObject({ code: 'FILE_TYPE_NOT_ALLOWED' });
    expect(repo.createStorageObject).not.toHaveBeenCalled();
  });

  it('rejects a file over the purpose max with FILE_TOO_LARGE', async () => {
    const service = createFileService(baseDeps());
    await expect(
      service.createUpload({
        purpose: 'AVATAR',
        entityId: 'user-1',
        filename: 'huge.png',
        mimeType: 'image/png',
        sizeBytes: 3 * 1024 * 1024, // AVATAR cap is 2MB
        uploadedById: 'user-1',
      }),
    ).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
  });

  it('generates a server-side key and creates a PENDING row, ignoring the client filename in the path', async () => {
    vi.mocked(repo.createStorageObject).mockResolvedValue(aStorageObject());
    const service = createFileService(baseDeps());

    await service.createUpload({
      purpose: 'PROOF_EVIDENCE',
      entityId: 'proof-1',
      filename: 'report.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1000,
      uploadedById: 'user-1',
    });

    const [createArgs] = vi.mocked(repo.createStorageObject).mock.calls[0]!;
    expect(createArgs.key).toMatch(/^proofs\/proof-1\/evidence\/[0-9a-f-]+\.pdf$/);
    expect(createArgs.originalName).toBe('report.pdf');
    expect(createArgs.uploadedById).toBe('user-1');
  });

  it('AC-6: two calls for the same purpose/entity/filename produce distinct keys', async () => {
    vi.mocked(repo.createStorageObject).mockResolvedValue(aStorageObject());
    const service = createFileService(baseDeps());

    await service.createUpload({
      purpose: 'PROOF_EVIDENCE',
      entityId: 'proof-1',
      filename: 'report.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1000,
      uploadedById: 'user-1',
    });
    await service.createUpload({
      purpose: 'PROOF_EVIDENCE',
      entityId: 'proof-1',
      filename: 'report.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1000,
      uploadedById: 'user-1',
    });

    const keyA = vi.mocked(repo.createStorageObject).mock.calls[0]![0].key;
    const keyB = vi.mocked(repo.createStorageObject).mock.calls[1]![0].key;
    expect(keyA).not.toBe(keyB);
  });
});

describe('completeUpload', () => {
  it('404 NOT_FOUND for an unknown objectId', async () => {
    vi.mocked(repo.findById).mockResolvedValue(null);
    const service = createFileService(baseDeps());
    await expect(service.completeUpload('nope', { userId: 'user-1' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('404 NOT_FOUND when the object belongs to another user', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ uploadedById: 'someone-else' }));
    const service = createFileService(baseDeps());
    await expect(service.completeUpload('object-1', { userId: 'user-1' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('409 UPLOAD_NOT_COMPLETED when nothing was PUT to the presigned URL', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject());
    const service = createFileService(baseDeps({ head: vi.fn().mockResolvedValue(null) }));
    await expect(service.completeUpload('object-1', { userId: 'user-1' })).rejects.toMatchObject({
      code: 'UPLOAD_NOT_COMPLETED',
    });
  });

  it('422 FILE_SIZE_MISMATCH when the real size differs from the declared size, and marks FAILED', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ sizeBytes: 1024 }));
    const service = createFileService(
      baseDeps({ head: vi.fn().mockResolvedValue({ contentLength: 5000, contentType: 'application/pdf', etag: 'x' }) }),
    );
    await expect(service.completeUpload('object-1', { userId: 'user-1' })).rejects.toMatchObject({
      code: 'FILE_SIZE_MISMATCH',
    });
    expect(repo.markFailed).toHaveBeenCalledWith('object-1');
  });

  it('AC-2: 422 FILE_CONTENT_MISMATCH when magic bytes contradict the declared type — an .exe renamed to .pdf', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ mimeType: 'application/pdf', sizeBytes: EXE_BYTES.length }),
    );
    const service = createFileService(
      baseDeps({
        head: vi
          .fn()
          .mockResolvedValue({ contentLength: EXE_BYTES.length, contentType: 'application/pdf', etag: 'x' }),
        readRange: vi.fn().mockResolvedValue(EXE_BYTES),
      }),
    );

    await expect(service.completeUpload('object-1', { userId: 'user-1' })).rejects.toMatchObject({
      code: 'FILE_CONTENT_MISMATCH',
    });
    expect(repo.markFailed).toHaveBeenCalledWith('object-1');
  });

  it('deletes the bytes when content verification fails', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ mimeType: 'application/pdf', sizeBytes: EXE_BYTES.length }),
    );
    const deleteFn = vi.fn().mockResolvedValue(undefined);
    const service = createFileService(
      baseDeps({
        head: vi
          .fn()
          .mockResolvedValue({ contentLength: EXE_BYTES.length, contentType: 'application/pdf', etag: 'x' }),
        readRange: vi.fn().mockResolvedValue(EXE_BYTES),
        delete: deleteFn,
      }),
    );

    await expect(service.completeUpload('object-1', { userId: 'user-1' })).rejects.toThrow();
    expect(deleteFn).toHaveBeenCalledWith('proofs/proof-1/evidence/object-1.pdf');
  });

  it('marks READY with the confirmed mimeType and sizeBytes on success', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ mimeType: 'application/pdf', sizeBytes: PDF_BYTES.length }),
    );
    vi.mocked(repo.markReady).mockResolvedValue(aStorageObject({ status: 'READY' }));
    const service = createFileService(
      baseDeps({
        head: vi
          .fn()
          .mockResolvedValue({ contentLength: PDF_BYTES.length, contentType: 'application/pdf', etag: 'x' }),
        readRange: vi.fn().mockResolvedValue(PDF_BYTES),
      }),
    );

    await service.completeUpload('object-1', { userId: 'user-1' });
    expect(repo.markReady).toHaveBeenCalledWith(
      'object-1',
      expect.objectContaining({ mimeType: 'application/pdf', sizeBytes: PDF_BYTES.length }),
    );
  });

  describe('video evidence', () => {
    function completeWith(bytes: Buffer, mimeType: string) {
      vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ mimeType, sizeBytes: bytes.length, key: 'proofs/proof-1/evidence/object-1.mp4' }));
      vi.mocked(repo.markReady).mockResolvedValue(aStorageObject({ status: 'READY', mimeType }));
      const service = createFileService(baseDeps({
        head: vi.fn().mockResolvedValue({ contentLength: bytes.length, contentType: mimeType, etag: 'x' }),
        readRange: vi.fn().mockResolvedValue(bytes),
      }));
      return service.completeUpload('object-1', { userId: 'user-1' });
    }

    it('marks an MP4 READY', async () => {
      await completeWith(fakeFtyp('isom'), 'video/mp4');
      expect(repo.markReady).toHaveBeenCalledWith('object-1', expect.objectContaining({ mimeType: 'video/mp4' }));
    });

    it('marks a QuickTime MOV READY', async () => {
      await completeWith(fakeFtyp('qt  '), 'video/quicktime');
      expect(repo.markReady).toHaveBeenCalledWith('object-1', expect.objectContaining({ mimeType: 'video/quicktime' }));
    });

    it('accepts an Apple "M4V "-branded file the browser declared as video/mp4', async () => {
      await completeWith(fakeFtyp('M4V '), 'video/mp4');
      expect(repo.markReady).toHaveBeenCalledWith('object-1', expect.objectContaining({ mimeType: 'video/mp4' }));
    });

    it('rejects a PNG declared as video/mp4 with FILE_CONTENT_MISMATCH', async () => {
      await expect(completeWith(fakePng(10, 10), 'video/mp4')).rejects.toMatchObject({ code: 'FILE_CONTENT_MISMATCH' });
      expect(repo.markFailed).toHaveBeenCalledWith('object-1');
    });
  });

  describe('minimum image dimensions (COMPANY_LOGO)', () => {
    it('AC-4 (ticket 101): a logo below the 128x128 minimum is 422 IMAGE_TOO_SMALL, and is marked FAILED', async () => {
      const png = fakePng(64, 64);
      vi.mocked(repo.findById).mockResolvedValue(
        aStorageObject({ purpose: 'COMPANY_LOGO', mimeType: 'image/png', sizeBytes: png.length }),
      );
      const deleteFn = vi.fn().mockResolvedValue(undefined);
      const service = createFileService(
        baseDeps({
          head: vi.fn().mockResolvedValue({ contentLength: png.length, contentType: 'image/png', etag: 'x' }),
          readRange: vi.fn().mockResolvedValue(png),
          delete: deleteFn,
        }),
      );

      await expect(service.completeUpload('object-1', { userId: 'user-1' })).rejects.toMatchObject({
        code: 'IMAGE_TOO_SMALL',
        details: { minWidth: 128, minHeight: 128, actualWidth: 64, actualHeight: 64 },
      });
      expect(repo.markFailed).toHaveBeenCalledWith('object-1');
      expect(deleteFn).toHaveBeenCalled();
      expect(repo.markReady).not.toHaveBeenCalled();
    });

    it('a logo meeting the minimum on both axes is marked READY', async () => {
      const png = fakePng(128, 200);
      vi.mocked(repo.findById).mockResolvedValue(
        aStorageObject({ purpose: 'COMPANY_LOGO', mimeType: 'image/png', sizeBytes: png.length }),
      );
      vi.mocked(repo.markReady).mockResolvedValue(aStorageObject({ status: 'READY', purpose: 'COMPANY_LOGO' }));
      const service = createFileService(
        baseDeps({
          head: vi.fn().mockResolvedValue({ contentLength: png.length, contentType: 'image/png', etag: 'x' }),
          readRange: vi.fn().mockResolvedValue(png),
        }),
      );

      await expect(service.completeUpload('object-1', { userId: 'user-1' })).resolves.toMatchObject({
        status: 'READY',
      });
    });

    it('a logo meeting width but not height is still IMAGE_TOO_SMALL', async () => {
      const png = fakePng(500, 100);
      vi.mocked(repo.findById).mockResolvedValue(
        aStorageObject({ purpose: 'COMPANY_LOGO', mimeType: 'image/png', sizeBytes: png.length }),
      );
      const service = createFileService(
        baseDeps({
          head: vi.fn().mockResolvedValue({ contentLength: png.length, contentType: 'image/png', etag: 'x' }),
          readRange: vi.fn().mockResolvedValue(png),
        }),
      );

      await expect(service.completeUpload('object-1', { userId: 'user-1' })).rejects.toMatchObject({
        code: 'IMAGE_TOO_SMALL',
      });
    });

    it('purposes with no minWidth/minHeight (e.g. PROOF_EVIDENCE) never run the dimension check', async () => {
      vi.mocked(repo.findById).mockResolvedValue(
        aStorageObject({ purpose: 'PROOF_EVIDENCE', mimeType: 'application/pdf', sizeBytes: PDF_BYTES.length }),
      );
      vi.mocked(repo.markReady).mockResolvedValue(aStorageObject({ status: 'READY' }));
      const readRange = vi.fn().mockResolvedValue(PDF_BYTES);
      const service = createFileService(
        baseDeps({
          head: vi.fn().mockResolvedValue({ contentLength: PDF_BYTES.length, contentType: 'application/pdf', etag: 'x' }),
          readRange,
        }),
      );

      await service.completeUpload('object-1', { userId: 'user-1' });
      // Called exactly once, for the magic-byte sniff — no second call for dimensions.
      expect(readRange).toHaveBeenCalledTimes(1);
    });
  });

  describe('supersedes (AC-3, ticket 101: replace-and-delete-previous)', () => {
    it('deletes the previous object only after the new one is confirmed READY', async () => {
      const png = fakePng(200, 200);
      vi.mocked(repo.findById).mockImplementation(async (id: string) => {
        if (id === 'object-1') {
          return aStorageObject({ id: 'object-1', purpose: 'COMPANY_LOGO', mimeType: 'image/png', sizeBytes: png.length });
        }
        if (id === 'old-logo') {
          return aStorageObject({ id: 'old-logo', key: 'companies/co-1/logo/old-logo.png', purpose: 'COMPANY_LOGO' });
        }
        return null;
      });
      vi.mocked(repo.markReady).mockResolvedValue(aStorageObject({ id: 'object-1', status: 'READY', purpose: 'COMPANY_LOGO' }));
      const deleteFn = vi.fn().mockResolvedValue(undefined);
      const service = createFileService(
        baseDeps({
          head: vi.fn().mockResolvedValue({ contentLength: png.length, contentType: 'image/png', etag: 'x' }),
          readRange: vi.fn().mockResolvedValue(png),
          delete: deleteFn,
        }),
      );

      await service.completeUpload('object-1', { userId: 'user-1' }, { supersedes: 'old-logo' });

      expect(repo.markReady).toHaveBeenCalled();
      expect(repo.deleteById).toHaveBeenCalledWith('old-logo');
      expect(deleteFn).toHaveBeenCalledWith('companies/co-1/logo/old-logo.png');
    });

    it('a missing/already-gone supersedes id is a silent no-op', async () => {
      const png = fakePng(200, 200);
      vi.mocked(repo.findById).mockImplementation(async (id: string) =>
        id === 'object-1'
          ? aStorageObject({ id: 'object-1', purpose: 'COMPANY_LOGO', mimeType: 'image/png', sizeBytes: png.length })
          : null,
      );
      vi.mocked(repo.markReady).mockResolvedValue(aStorageObject({ id: 'object-1', status: 'READY' }));
      const service = createFileService(
        baseDeps({
          head: vi.fn().mockResolvedValue({ contentLength: png.length, contentType: 'image/png', etag: 'x' }),
          readRange: vi.fn().mockResolvedValue(png),
        }),
      );

      await expect(
        service.completeUpload('object-1', { userId: 'user-1' }, { supersedes: 'already-gone' }),
      ).resolves.toMatchObject({ status: 'READY' });
      expect(repo.deleteById).not.toHaveBeenCalled();
    });

    it('no supersedes option: nothing extra is deleted (existing single-object behavior unchanged)', async () => {
      vi.mocked(repo.findById).mockResolvedValue(
        aStorageObject({ mimeType: 'application/pdf', sizeBytes: PDF_BYTES.length }),
      );
      vi.mocked(repo.markReady).mockResolvedValue(aStorageObject({ status: 'READY' }));
      const service = createFileService(
        baseDeps({
          head: vi.fn().mockResolvedValue({ contentLength: PDF_BYTES.length, contentType: 'application/pdf', etag: 'x' }),
          readRange: vi.fn().mockResolvedValue(PDF_BYTES),
        }),
      );

      await service.completeUpload('object-1', { userId: 'user-1' });
      expect(repo.deleteById).not.toHaveBeenCalled();
    });
  });
});

describe('getSignedUrl', () => {
  it('404 NOT_FOUND for an unknown object', async () => {
    vi.mocked(repo.findById).mockResolvedValue(null);
    const service = createFileService(baseDeps());
    await expect(service.getSignedUrl('nope', null)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('404 NOT_FOUND for a PENDING object — not a file until READY', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ status: 'PENDING' }));
    const service = createFileService(baseDeps());
    await expect(service.getSignedUrl('object-1', { userId: 'user-1' } as never)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('AC-4: RESUME — the owner may read it', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ purpose: 'RESUME', status: 'READY', uploadedById: 'user-1' }),
    );
    const service = createFileService(baseDeps());
    const dto = await service.getSignedUrl('object-1', {
      userId: 'user-1',
      platformRole: 'BUILDER',
      memberships: [],
    } as never);
    expect(dto.url).toBe('https://storage.example.com/signed-read');
  });

  it('AC-4: RESUME — a platform PARTNER cannot read it', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ purpose: 'RESUME', status: 'READY', uploadedById: 'user-1' }),
    );
    const service = createFileService(baseDeps());
    await expect(
      service.getSignedUrl('object-1', { userId: 'admin-1', platformRole: 'PARTNER', memberships: [] } as never),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('AC-4: RESUME — a stranger (e.g. a company admin) gets 403 FORBIDDEN, not the URL', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ purpose: 'RESUME', status: 'READY', uploadedById: 'user-1' }),
    );
    const service = createFileService(baseDeps());
    await expect(
      service.getSignedUrl('object-1', { userId: 'company-admin', platformRole: 'COMPANY_USER', memberships: [] } as never),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('RESUME — anonymous gets 403 FORBIDDEN', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ purpose: 'RESUME', status: 'READY', uploadedById: 'user-1' }),
    );
    const service = createFileService(baseDeps());
    await expect(service.getSignedUrl('object-1', null)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('uses the shorter private TTL for RESUME', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ purpose: 'RESUME', status: 'READY', uploadedById: 'user-1' }),
    );
    const createSignedReadUrl = vi.fn().mockResolvedValue('https://storage.example.com/signed-read');
    const service = createFileService(baseDeps({ createSignedReadUrl }));
    await service.getSignedUrl('object-1', { userId: 'user-1', platformRole: 'BUILDER', memberships: [] } as never);
    expect(createSignedReadUrl).toHaveBeenCalledWith(expect.any(String), 300);
  });

  it('default fallback (no injected isVisible): non-owner denied with 404 for other purposes', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ purpose: 'PROOF_EVIDENCE', status: 'READY', uploadedById: 'user-1' }),
    );
    const service = createFileService(baseDeps());
    await expect(
      service.getSignedUrl('object-1', { userId: 'stranger', platformRole: 'BUILDER', memberships: [] } as never),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('default fallback: owner is allowed for other purposes', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ purpose: 'PROOF_EVIDENCE', status: 'READY', uploadedById: 'user-1' }),
    );
    const service = createFileService(baseDeps());
    await expect(
      service.getSignedUrl('object-1', { userId: 'user-1', platformRole: 'BUILDER', memberships: [] } as never),
    ).resolves.toBeDefined();
  });

  it('an injected isVisible resolver overrides the default for non-RESUME purposes', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ purpose: 'PROOF_EVIDENCE', status: 'READY', uploadedById: 'user-1' }),
    );
    const isVisible = vi.fn().mockResolvedValue(true);
    const service = createFileService({ ...baseDeps(), isVisible });
    await expect(service.getSignedUrl('object-1', null)).resolves.toBeDefined();
    expect(isVisible).toHaveBeenCalled();
  });

  it('a page of a document gets its own link, under the same rules as the file', async () => {
    const pages = [{ width: 1, height: 1 }, { width: 1, height: 1 }];
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ status: 'READY', previewStatus: 'READY', previewPages: pages }));
    const sign = vi.fn().mockResolvedValue('https://signed.test/page'), service = createFileService(baseDeps({ createSignedReadUrl: sign }));
    const owner = { userId: 'user-1', platformRole: 'BUILDER', memberships: [] } as never;
    expect(await service.getSignedUrl('object-1', owner, 2)).toMatchObject({ url: 'https://signed.test/page', mimeType: 'image/jpeg' });
    expect(sign.mock.calls[0]![0]).toBe('proofs/proof-1/evidence/object-1.pdf.pages/2.jpg');
    await expect(service.getSignedUrl('object-1', owner, 3)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(service.getSignedUrl('object-1', { userId: 'stranger', platformRole: 'BUILDER', memberships: [] } as never, 1)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('AC-5: the returned DTO never contains the raw storage key', async () => {
    vi.mocked(repo.findById).mockResolvedValue(
      aStorageObject({ purpose: 'RESUME', status: 'READY', uploadedById: 'user-1' }),
    );
    const service = createFileService(baseDeps());
    const dto = await service.getSignedUrl('object-1', {
      userId: 'user-1',
      platformRole: 'BUILDER',
      memberships: [],
    } as never);
    expect('key' in dto).toBe(false);
    expect(JSON.stringify(dto)).not.toContain('proofs/proof-1/evidence');
  });
});

describe('deleteObject', () => {
  it('404 NOT_FOUND for an unknown object', async () => {
    vi.mocked(repo.findById).mockResolvedValue(null);
    const service = createFileService(baseDeps());
    await expect(service.deleteObject('nope', { userId: 'user-1', platformRole: 'BUILDER', memberships: [] } as never)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('403 FORBIDDEN for a non-owner, non-admin', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ uploadedById: 'user-1' }));
    const service = createFileService(baseDeps());
    await expect(
      service.deleteObject('object-1', { userId: 'stranger', platformRole: 'BUILDER', memberships: [] } as never),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('the owner can delete: row and bytes both removed', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ uploadedById: 'user-1' }));
    const deleteFn = vi.fn().mockResolvedValue(undefined);
    const service = createFileService(baseDeps({ delete: deleteFn }));

    await service.deleteObject('object-1', { userId: 'user-1', platformRole: 'BUILDER', memberships: [] } as never);
    expect(repo.deleteById).toHaveBeenCalledWith('object-1');
    expect(deleteFn).toHaveBeenCalledWith('proofs/proof-1/evidence/object-1.pdf');
  });

  it('a document goes together with its page pictures', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ uploadedById: 'user-1', status: 'READY', previewStatus: 'READY', previewPages: [{ width: 1, height: 1 }, { width: 1, height: 1 }] }));
    const deleteFn = vi.fn().mockResolvedValue(undefined);
    await createFileService(baseDeps({ delete: deleteFn })).deleteObject('object-1', { userId: 'user-1', platformRole: 'BUILDER', memberships: [] } as never);
    const key = 'proofs/proof-1/evidence/object-1.pdf';
    expect(deleteFn.mock.calls.map(call => call[0])).toEqual([`${key}.pages/1.jpg`, `${key}.pages/2.jpg`, key]);
  });

  it('a platform PARTNER cannot delete someone else\'s object', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ uploadedById: 'user-1' }));
    const service = createFileService(baseDeps());
    await expect(
      service.deleteObject('object-1', { userId: 'admin-1', platformRole: 'PARTNER', memberships: [] } as never),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('409 FILE_IN_USE when an injected isInUse check reports the object is referenced', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ uploadedById: 'user-1' }));
    const isInUse = vi.fn().mockResolvedValue(true);
    const service = createFileService({ ...baseDeps(), isInUse });
    await expect(
      service.deleteObject('object-1', { userId: 'user-1', platformRole: 'BUILDER', memberships: [] } as never),
    ).rejects.toMatchObject({ code: 'FILE_IN_USE' });
    expect(repo.deleteById).not.toHaveBeenCalled();
  });

  it('without an injected isInUse, deletion is never blocked (default: never in use)', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ uploadedById: 'user-1' }));
    const service = createFileService(baseDeps());
    await expect(
      service.deleteObject('object-1', { userId: 'user-1', platformRole: 'BUILDER', memberships: [] } as never),
    ).resolves.toBeUndefined();
  });
});

describe('resolveUrl', () => {
  it('returns null for an unknown object — no visibility check to fail, just nothing to resolve', async () => {
    vi.mocked(repo.findById).mockResolvedValue(null);
    const service = createFileService(baseDeps());
    await expect(service.resolveUrl('nope')).resolves.toBeNull();
  });

  it('returns null for a non-READY object', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ status: 'PENDING' }));
    const service = createFileService(baseDeps());
    await expect(service.resolveUrl('object-1')).resolves.toBeNull();
  });

  it('performs no actor/visibility check at all — trusts the caller already authorized at the resource level', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ status: 'READY', purpose: 'COMPANY_LOGO' }));
    const isVisible = vi.fn();
    const service = createFileService({ ...baseDeps(), isVisible });
    await expect(service.resolveUrl('object-1')).resolves.toBe('https://storage.example.com/signed-read');
    expect(isVisible).not.toHaveBeenCalled();
  });

  it('uses the public TTL, not the private one', async () => {
    vi.mocked(repo.findById).mockResolvedValue(aStorageObject({ status: 'READY', purpose: 'COMPANY_LOGO' }));
    const createSignedReadUrl = vi.fn().mockResolvedValue('https://storage.example.com/signed-read');
    const service = createFileService(baseDeps({ createSignedReadUrl }));
    await service.resolveUrl('object-1');
    expect(createSignedReadUrl).toHaveBeenCalledWith(expect.any(String), 3600);
  });
});
