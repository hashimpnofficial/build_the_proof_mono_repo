import { describe, expect, it } from 'vitest';
import { STORAGE_LIMITS } from '@/config/constants.js';

const MB = 1024 * 1024;

describe('STORAGE_LIMITS (file-storage.md §5)', () => {
  it('PROOF_EVIDENCE: pdf/png/jpeg/webp/zip/docx/pptx/xlsx/mp4/webm/mov, 25 MB per file', () => {
    expect(STORAGE_LIMITS.PROOF_EVIDENCE.maxBytes).toBe(25 * MB);
    expect(STORAGE_LIMITS.PROOF_EVIDENCE.allowedMimeTypes.sort()).toEqual(
      [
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
      ].sort(),
    );
  });

  it('PROOF_COVER: png/jpeg/webp, 5 MB', () => {
    expect(STORAGE_LIMITS.PROOF_COVER.maxBytes).toBe(5 * MB);
    expect(STORAGE_LIMITS.PROOF_COVER.allowedMimeTypes.sort()).toEqual(
      ['image/png', 'image/jpeg', 'image/webp'].sort(),
    );
  });

  it('AVATAR: png/jpeg/webp, 2 MB', () => {
    expect(STORAGE_LIMITS.AVATAR.maxBytes).toBe(2 * MB);
    expect(STORAGE_LIMITS.AVATAR.allowedMimeTypes.sort()).toEqual(
      ['image/png', 'image/jpeg', 'image/webp'].sort(),
    );
  });

  it('RESUME: pdf/doc/docx, 10 MB', () => {
    expect(STORAGE_LIMITS.RESUME.maxBytes).toBe(10 * MB);
    expect(STORAGE_LIMITS.RESUME.allowedMimeTypes.sort()).toEqual(
      [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ].sort(),
    );
  });

  it('COMPANY_LOGO: png/jpeg/webp, 2 MB', () => {
    expect(STORAGE_LIMITS.COMPANY_LOGO.maxBytes).toBe(2 * MB);
    expect(STORAGE_LIMITS.COMPANY_LOGO.allowedMimeTypes.sort()).toEqual(
      ['image/png', 'image/jpeg', 'image/webp'].sort(),
    );
  });

  it('ARCHIVED_DOCUMENT: pdf/png/jpeg, 10 MB', () => {
    expect(STORAGE_LIMITS.ARCHIVED_DOCUMENT.maxBytes).toBe(10 * MB);
    expect(STORAGE_LIMITS.ARCHIVED_DOCUMENT.allowedMimeTypes.sort()).toEqual(
      ['application/pdf', 'image/png', 'image/jpeg'].sort(),
    );
  });

  it('has an entry for every StoragePurpose, no more, no fewer', () => {
    expect(Object.keys(STORAGE_LIMITS).sort()).toEqual(
      ['PROOF_EVIDENCE', 'PROOF_COVER', 'AVATAR', 'RESUME', 'COMPANY_LOGO', 'ARCHIVED_DOCUMENT', 'COMPANY_MEDIA', 'CHALLENGE_RESOURCE', 'MESSAGE_ATTACHMENT'].sort(),
    );
  });
});
