import { describe, expect, it } from 'vitest';
import { buildStorageKey, extensionForMimeType } from '@/lib/storage/storage.service.js';

describe('buildStorageKey', () => {
  it('follows the documented per-purpose convention', () => {
    expect(buildStorageKey('PROOF_EVIDENCE', 'proof-1', 'object-1', 'application/pdf')).toBe(
      'proofs/proof-1/evidence/object-1.pdf',
    );
    expect(buildStorageKey('PROOF_COVER', 'proof-1', 'object-1', 'image/png')).toBe(
      'proofs/proof-1/cover/object-1.png',
    );
    expect(buildStorageKey('AVATAR', 'user-1', 'object-1', 'image/jpeg')).toBe(
      'users/user-1/avatar/object-1.jpg',
    );
    expect(buildStorageKey('RESUME', 'user-1', 'object-1', 'application/pdf')).toBe(
      'users/user-1/resume/object-1.pdf',
    );
    expect(buildStorageKey('COMPANY_LOGO', 'company-1', 'object-1', 'image/webp')).toBe(
      'companies/company-1/logo/object-1.webp',
    );
    expect(buildStorageKey('ARCHIVED_DOCUMENT', 'company-1', 'object-1', 'application/pdf')).toBe(
      'companies/company-1/verification/object-1.pdf',
    );
  });

  it('AC-6: two proofs uploading a same-named file get distinct keys — the objectId, not the filename, determines the path', () => {
    const keyA = buildStorageKey('PROOF_EVIDENCE', 'proof-A', 'object-A', 'application/pdf');
    const keyB = buildStorageKey('PROOF_EVIDENCE', 'proof-B', 'object-B', 'application/pdf');
    expect(keyA).not.toBe(keyB);
    // Neither key contains anything derived from a client-supplied filename like "report.pdf".
    expect(keyA).toBe('proofs/proof-A/evidence/object-A.pdf');
    expect(keyB).toBe('proofs/proof-B/evidence/object-B.pdf');
  });

  it('never embeds a client-supplied filename — only the purpose prefix, entityId, objectId and derived extension', () => {
    const key = buildStorageKey('PROOF_EVIDENCE', 'proof-1', 'object-1', 'application/pdf');
    expect(key).not.toContain('report');
  });
});

describe('extensionForMimeType', () => {
  it.each([
    ['application/pdf', '.pdf'],
    ['image/png', '.png'],
    ['image/jpeg', '.jpg'],
    ['image/webp', '.webp'],
    ['application/zip', '.zip'],
    ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
    ['application/vnd.openxmlformats-officedocument.presentationml.presentation', '.pptx'],
    ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.xlsx'],
    ['application/msword', '.doc'],
  ])('%s → %s', (mimeType, ext) => {
    expect(extensionForMimeType(mimeType)).toBe(ext);
  });

  it('returns an empty string for an unknown MIME type rather than throwing', () => {
    expect(extensionForMimeType('application/x-msdownload')).toBe('');
  });
});
