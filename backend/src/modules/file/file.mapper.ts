import type { StorageObject } from '@prisma/client';
import type { PresignedUpload } from '@/lib/storage/storage.service.js';

// Every DTO below is a new object with an explicit field list — never a spread
// of the entity. The storage key is never in any response, public or private.

export interface FileUrlDto {
  url: string;
  expiresAt: Date;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export function toFileUrlDto(object: StorageObject, url: string, expiresAt: Date): FileUrlDto {
  return {
    url,
    expiresAt,
    originalName: object.originalName,
    mimeType: object.mimeType,
    sizeBytes: object.sizeBytes,
  };
}

export interface StorageObjectDto {
  objectId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  readyAt: Date | null;
}

export function toStorageObjectDto(object: StorageObject): StorageObjectDto {
  return {
    objectId: object.id,
    originalName: object.originalName,
    mimeType: object.mimeType,
    sizeBytes: object.sizeBytes,
    readyAt: object.readyAt,
  };
}

export interface PresignedUploadDto {
  objectId: string;
  uploadUrl: string;
  expiresAt: Date;
  requiredHeaders: Record<string, string>;
}

export function toPresignedUploadDto(presigned: PresignedUpload): PresignedUploadDto {
  return {
    objectId: presigned.objectId,
    uploadUrl: presigned.uploadUrl,
    expiresAt: presigned.expiresAt,
    requiredHeaders: presigned.requiredHeaders,
  };
}
