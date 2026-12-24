import type { StoragePurpose } from '@prisma/client';

export interface CreatePresignedUploadParams {
  objectId: string;
  key: string;
  mimeType: string;
  maxBytes: number;
  /**
   * Exact size the client declared. When given, the S3 driver signs it into the URL so the
   * bucket itself refuses an upload of any other size (the cap is not just checked afterwards).
   */
  sizeBytes?: number;
  expiresInSeconds?: number;
}

export interface PresignedUpload {
  objectId: string;
  key: string;
  uploadUrl: string;
  expiresAt: Date;
  requiredHeaders: Record<string, string>;
  uploadMethod?: 'PUT' | 'POST';
  formData?: Record<string, string>;
}

export interface ObjectHead {
  contentLength: number;
  contentType: string;
  etag: string;
}

export interface StorageService {
  createPresignedUpload(params: CreatePresignedUploadParams): Promise<PresignedUpload>;

  /** Short-lived read URL. TTL is short by design — see file-storage.md §7. */
  createSignedReadUrl(key: string, expiresInSeconds?: number): Promise<string>;

  /** Verifies what actually landed in the bucket. */
  head(key: string): Promise<ObjectHead | null>;

  /** First bytes only, for magic-byte inspection. */
  readRange(key: string, bytes: number): Promise<Buffer>;

  /** The whole file, for the API's own background work. */
  read(key: string): Promise<Buffer>;

  /** Stores a file the API made itself. User uploads go straight to storage through a presigned URL. */
  write(key: string, body: Buffer, contentType: string): Promise<void>;

  delete(key: string): Promise<void>;
  deletePrefix(prefix: string): Promise<void>;
}

// Server-generated key convention per file-storage.md §3. A client-supplied
// filename never becomes part of a key; objectId (a UUID) is what makes
// collisions impossible, replacing the old proofs/{uid}/draft/ bug.
const KEY_PREFIX: Record<StoragePurpose, (entityId: string) => string> = {
  COMPANY_MEDIA: (entityId) => `companies/${entityId}/media`,
  CHALLENGE_RESOURCE: (entityId) => `challenges/${entityId}/resources`,
  MESSAGE_ATTACHMENT: (entityId) => `conversations/${entityId}/attachments`,
  PROOF_EVIDENCE: (entityId) => `proofs/${entityId}/evidence`,
  PROOF_COVER: (entityId) => `proofs/${entityId}/cover`,
  AVATAR: (entityId) => `users/${entityId}/avatar`,
  RESUME: (entityId) => `users/${entityId}/resume`,
  COMPANY_LOGO: (entityId) => `companies/${entityId}/logo`,
  ARCHIVED_DOCUMENT: (entityId) => `companies/${entityId}/verification`,
};

export function buildStorageKey(
  purpose: StoragePurpose,
  entityId: string,
  objectId: string,
  mimeType: string,
): string {
  return `${KEY_PREFIX[purpose](entityId)}/${objectId}${extensionForMimeType(mimeType)}`;
}

const MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/zip': '.zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/msword': '.doc',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

// The extension is derived from the validated MIME type, never from the upload
// name, so a .exe renamed to .pdf cannot produce a .exe key.
export function extensionForMimeType(mimeType: string): string {
  return MIME_EXTENSIONS[mimeType] ?? '';
}
