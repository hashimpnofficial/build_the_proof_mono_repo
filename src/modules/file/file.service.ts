import { randomUUID } from 'node:crypto';
import { fileTypeFromBuffer } from 'file-type';
import { imageSize } from 'image-size';
import type { StorageObject, StoragePurpose } from '@prisma/client';
import { STORAGE_LIMITS } from '@/config/constants.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PayloadTooLargeError,
  ValidationError,
} from '@/lib/errors.js';
import { buildStorageKey, type StorageService } from '@/lib/storage/storage.service.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './file.repository.js';
import { toFileUrlDto, type FileUrlDto } from './file.mapper.js';

export interface FileServiceDeps {
  storage: StorageService;
  bucket: string;
  publicUrlTtlSeconds: number;
  privateUrlTtlSeconds: number;
  /**
   * Purpose-specific visibility rule, injected. The owning module for each
   * purpose (proof/company/builder-profile — tickets 201, 105, 101, 210) wires
   * the real state-dependent check (e.g. "proof is VERIFIED"). Without one, the
   * safe default is owner-or-admin only — never confirms existence to anyone else.
   */
  isVisible?: (params: { object: StorageObject; actor: Actor | null }) => Promise<boolean>;
  /**
   * Whether a resource still references this object, injected. Without one,
   * deletion is never blocked — the owning module (e.g. proof's ProofFile link)
   * wires the real check once it exists.
   */
  isInUse?: (objectId: string) => Promise<boolean>;
}

export interface CreateUploadInput {
  purpose: StoragePurpose;
  entityId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedById: string;
}

const MAGIC_BYTE_SNIFF_LENGTH = 4096;
// Dimension headers (esp. JPEG SOF markers behind EXIF/ICC segments) can sit well
// past the magic-byte sample, so purposes with a minWidth/minHeight get a larger read.
const IMAGE_DIMENSION_SNIFF_LENGTH = 65_536;

export function createFileService(deps: FileServiceDeps) {
  async function createUpload(input: CreateUploadInput) {
    const limit = STORAGE_LIMITS[input.purpose];

    if (!limit.allowedMimeTypes.includes(input.mimeType)) {
      throw new ValidationError('FILE_TYPE_NOT_ALLOWED', { allowed: limit.allowedMimeTypes });
    }
    if (input.sizeBytes > limit.maxBytes) {
      throw new PayloadTooLargeError('FILE_TOO_LARGE', { maxBytes: limit.maxBytes });
    }

    const objectId = randomUUID();
    const key = buildStorageKey(input.purpose, input.entityId, objectId, input.mimeType);

    await repo.createStorageObject({
      id: objectId,
      key,
      bucket: deps.bucket,
      purpose: input.purpose,
      originalName: input.filename,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      uploadedById: input.uploadedById,
    });

    return deps.storage.createPresignedUpload({
      objectId,
      key,
      mimeType: input.mimeType,
      maxBytes: limit.maxBytes,
    });
  }

  async function completeUpload(
    objectId: string,
    actor: { userId: string },
    options: { supersedes?: string | null } = {},
  ): Promise<StorageObject> {
    const object = await repo.findById(objectId);
    if (!object || object.uploadedById !== actor.userId) {
      throw new NotFoundError('NOT_FOUND');
    }

    const head = await deps.storage.head(object.key);
    if (!head) {
      throw new ConflictError('UPLOAD_NOT_COMPLETED');
    }

    if (head.contentLength !== object.sizeBytes) {
      await repo.markFailed(objectId);
      await deps.storage.delete(object.key);
      throw new ValidationError('FILE_SIZE_MISMATCH', {
        declared: object.sizeBytes,
        actual: head.contentLength,
      });
    }

    const sample = await deps.storage.readRange(object.key, MAGIC_BYTE_SNIFF_LENGTH);
    const detected = await fileTypeFromBuffer(sample);
    const limit = STORAGE_LIMITS[object.purpose];
    const detectedMime = detected?.mime;

    if (!detectedMime || detectedMime !== object.mimeType || !limit.allowedMimeTypes.includes(detectedMime)) {
      await repo.markFailed(objectId);
      await deps.storage.delete(object.key);
      throw new ValidationError('FILE_CONTENT_MISMATCH', {
        declared: object.mimeType,
        detected: detectedMime ?? null,
      });
    }

    if (limit.minWidth || limit.minHeight) {
      const imageSample = await deps.storage.readRange(object.key, IMAGE_DIMENSION_SNIFF_LENGTH);
      let width = 0;
      let height = 0;
      try {
        ({ width = 0, height = 0 } = imageSize(imageSample));
      } catch {
        // Unparseable dimensions are treated as failing the minimum, not a separate error —
        // a real image within the declared MIME type always yields readable dimensions.
      }
      if (width < (limit.minWidth ?? 0) || height < (limit.minHeight ?? 0)) {
        await repo.markFailed(objectId);
        await deps.storage.delete(object.key);
        throw new ValidationError('IMAGE_TOO_SMALL', {
          minWidth: limit.minWidth ?? 0,
          minHeight: limit.minHeight ?? 0,
          actualWidth: width,
          actualHeight: height,
        });
      }
    }

    const ready = await repo.markReady(objectId, { mimeType: detectedMime, sizeBytes: head.contentLength });

    // AC-3 (ticket 101): the previous single-instance object (e.g. a company's prior
    // logo) is deleted only now that the replacement is confirmed READY — never before.
    if (options.supersedes) {
      const previous = await repo.findById(options.supersedes);
      if (previous) {
        await deps.storage.delete(previous.key);
        await repo.deleteById(previous.id);
      }
    }

    return ready;
  }

  async function defaultIsVisible(object: StorageObject, actor: Actor | null): Promise<boolean> {
    if (!actor) return false;
    if (actor.platformRole === 'ADMIN') return true;
    return actor.userId === object.uploadedById;
  }

  async function getSignedUrl(objectId: string, actor: Actor | null): Promise<FileUrlDto> {
    const object = await repo.findById(objectId);
    if (!object || object.status !== 'READY') {
      throw new NotFoundError('NOT_FOUND');
    }

    if (object.purpose === 'RESUME') {
      // Owner and platform admin only — never a company, not even one applied
      // to. Existence is knowable in context (e.g. an application listing), so
      // denial here is 403, not 404 — matches api/files.md's own example.
      const isOwnerOrAdmin = actor !== null && (actor.userId === object.uploadedById || actor.platformRole === 'ADMIN');
      if (!isOwnerOrAdmin) {
        throw new ForbiddenError('FORBIDDEN');
      }
    } else {
      const visible = deps.isVisible
        ? await deps.isVisible({ object, actor })
        : await defaultIsVisible(object, actor);
      if (!visible) {
        throw new NotFoundError('NOT_FOUND');
      }
    }

    const ttlSeconds = object.purpose === 'RESUME' ? deps.privateUrlTtlSeconds : deps.publicUrlTtlSeconds;
    const url = await deps.storage.createSignedReadUrl(object.key, ttlSeconds);
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    return toFileUrlDto(object, url, expiresAt);
  }

  async function deleteObject(objectId: string, actor: Actor): Promise<void> {
    const object = await repo.findById(objectId);
    if (!object) {
      throw new NotFoundError('NOT_FOUND');
    }
    if (actor.userId !== object.uploadedById && actor.platformRole !== 'ADMIN') {
      throw new ForbiddenError('FORBIDDEN');
    }

    if (deps.isInUse && (await deps.isInUse(objectId))) {
      throw new ConflictError('FILE_IN_USE');
    }

    await repo.deleteById(objectId);
    await deps.storage.delete(object.key);
  }

  // For a caller that has already authorized access to the *owning* resource
  // (e.g. a company profile the viewer can already see) — unlike getSignedUrl,
  // this performs no per-object visibility check of its own. Never expose this
  // directly to an arbitrary objectId supplied by the client.
  async function resolveUrl(objectId: string): Promise<string | null> {
    const object = await repo.findById(objectId);
    if (!object || object.status !== 'READY') {
      return null;
    }
    return deps.storage.createSignedReadUrl(object.key, deps.publicUrlTtlSeconds);
  }

  return { createUpload, completeUpload, getSignedUrl, deleteObject, resolveUrl };
}
