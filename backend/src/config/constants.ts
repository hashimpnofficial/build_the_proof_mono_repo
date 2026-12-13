import type { StoragePurpose } from '@prisma/client';

const MB = 1024 * 1024;

export interface StorageLimit {
  allowedMimeTypes: string[];
  maxBytes: number;
  /** Images only — checked at complete() time. Absent means no minimum. */
  minWidth?: number;
  minHeight?: number;
}

// Single source per file-storage.md §5. No module duplicates these numbers.
export const STORAGE_LIMITS: Record<StoragePurpose, StorageLimit> = {
  ARCHIVED_DOCUMENT: { allowedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg'], maxBytes: 10 * MB },
  MESSAGE_ATTACHMENT: { allowedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], maxBytes: 10 * MB },
  COMPANY_MEDIA: { allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'], maxBytes: 5 * MB },
  CHALLENGE_RESOURCE: { allowedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], maxBytes: 10 * MB },
  PROOF_EVIDENCE: {
    allowedMimeTypes: [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/webp',
      'application/zip',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'video/mp4',
      'video/webm',
      'video/quicktime',
    ],
    // 25 MB per file (BR-23, VR-23, file-storage.md §5). The 100 MB figure is the per-proof total
    // below, not a per-file limit.
    maxBytes: 25 * MB,
  },
  PROOF_COVER: {
    allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    maxBytes: 5 * MB,
  },
  AVATAR: {
    allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    maxBytes: 2 * MB,
  },
  RESUME: {
    allowedMimeTypes: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    maxBytes: 10 * MB,
  },
  COMPANY_LOGO: {
    allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    maxBytes: 2 * MB,
    minWidth: 128,
    minHeight: 128,
  },
};

// Proof-level (not per-file) limits — enforced by the proof module (ticket 201),
// which is the only one that can query existing evidence to check them.
export const PROOF_EVIDENCE_TOTAL_QUOTA_BYTES = 100 * MB;
export const PROOF_EVIDENCE_ITEM_LIMIT = 20;

export const ORPHAN_SWEEP_CRON = '*/15 * * * *';
export const ORPHAN_SWEEP_MAX_AGE_MINUTES = 60;
