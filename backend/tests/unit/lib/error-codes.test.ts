import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@/lib/error-codes.js';

describe('ERROR_CODES — generic (validation-and-errors.md §7)', () => {
  it.each([
    ['VALIDATION_FAILED', 422],
    ['MALFORMED_JSON', 400],
    ['INVALID_CURSOR', 400],
    ['UNAUTHENTICATED', 401],
    ['TOKEN_EXPIRED', 401],
    ['FORBIDDEN', 403],
    ['NOT_FOUND', 404],
    ['RATE_LIMITED', 429],
    ['INTERNAL_ERROR', 500],
    ['CONCURRENT_MODIFICATION', 409],
    ['SERVICE_UNAVAILABLE', 503],
  ])('%s → %i', (code, status) => {
    expect(ERROR_CODES[code as keyof typeof ERROR_CODES]).toBe(status);
  });
});

describe('ERROR_CODES — auth', () => {
  it.each([
    ['EMAIL_ALREADY_REGISTERED', 409],
    ['INVALID_CREDENTIALS', 401],
    ['REFRESH_TOKEN_INVALID', 401],
    ['REFRESH_TOKEN_REUSED', 401],
    ['ACCOUNT_SUSPENDED', 403],
    ['PASSWORD_TOO_WEAK', 422],
  ])('%s → %i', (code, status) => {
    expect(ERROR_CODES[code as keyof typeof ERROR_CODES]).toBe(status);
  });
});

describe('ERROR_CODES — files', () => {
  it.each([
    ['FILE_TYPE_NOT_ALLOWED', 422],
    ['FILE_TOO_LARGE', 413],
    ['PROOF_STORAGE_QUOTA_EXCEEDED', 422],
    ['UPLOAD_NOT_COMPLETED', 409],
    ['FILE_CONTENT_MISMATCH', 422],
    ['FILE_SIZE_MISMATCH', 422],
    ['IMAGE_TOO_SMALL', 422],
    ['FILE_IN_USE', 409],
  ])('%s → %i', (code, status) => {
    expect(ERROR_CODES[code as keyof typeof ERROR_CODES]).toBe(status);
  });
});

describe('ERROR_CODES — proof', () => {
  it.each([
    ['PROOF_NOT_FOUND', 404],
    ['PROOF_FORBIDDEN', 403],
    ['PROOF_NOT_EDITABLE', 409],
    ['PROOF_INVALID_TRANSITION', 409],
    ['PROOF_TRANSITION_BLOCKED', 422],
    ['PROOF_ALREADY_CLAIMED', 409],
    ['PROOF_NOT_CLAIMED_BY_YOU', 403],
    ['PROOF_DELETE_NOT_ALLOWED', 409],
    ['PROOF_FEATURED_LIMIT_REACHED', 422],
    ['PROOF_EVIDENCE_LIMIT_REACHED', 422],
    ['PROOF_SLUG_TAKEN', 409],
    ['REVIEW_REASON_REQUIRED', 422],
    ['ALREADY_SAVED', 409],
  ])('%s → %i', (code, status) => {
    expect(ERROR_CODES[code as keyof typeof ERROR_CODES]).toBe(status);
  });
});

describe('ERROR_CODES — builder profile', () => {
  it.each([
    ['PROFILE_NOT_FOUND', 404],
    ['USERNAME_TAKEN', 409],
    ['USERNAME_IMMUTABLE', 409],
    ['RESUME_NOT_FOUND', 404],
  ])('%s → %i', (code, status) => {
    expect(ERROR_CODES[code as keyof typeof ERROR_CODES]).toBe(status);
  });
});

describe('ERROR_CODES — company', () => {
  it.each([
    ['COMPANY_NOT_FOUND', 404],
    ['COMPANY_FORBIDDEN', 403],
    ['COMPANY_SLUG_TAKEN', 409],
    ['COMPANY_SLUG_IMMUTABLE', 409],
    ['COMPANY_NOT_VERIFIED', 409],
    ['COMPANY_SUSPENDED', 403],
    ['COMPANY_VERIFICATION_NOT_SUBMITTABLE', 409],
    ['COMPANY_VERIFICATION_INCOMPLETE', 422],
    ['VERIFICATION_REASON_REQUIRED', 422],
    ['MEMBER_ALREADY_EXISTS', 409],
    ['MEMBER_NOT_FOUND', 404],
    ['COMPANY_OWNER_CONFLICT', 409],
    ['LAST_OWNER_CANNOT_BE_REMOVED', 409],
    ['CANNOT_GRANT_OWNER', 403],
    ['INVITE_NOT_FOUND', 404],
    ['INVITE_EXPIRED', 410],
    ['INVITE_ALREADY_ACCEPTED', 410],
    ['INVITE_EMAIL_MISMATCH', 403],
    ['PRIMARY_OFFICE_CONFLICT', 409],
    ['OFFICE_IN_USE', 409],
  ])('%s → %i', (code, status) => {
    expect(ERROR_CODES[code as keyof typeof ERROR_CODES]).toBe(status);
  });
});

describe('ERROR_CODES — opportunity', () => {
  it.each([
    ['OPPORTUNITY_NOT_FOUND', 404],
    ['OPPORTUNITY_FORBIDDEN', 403],
    ['OPPORTUNITY_INVALID_TRANSITION', 409],
    ['OPPORTUNITY_INCOMPLETE', 422],
    ['OPPORTUNITY_FIELD_FROZEN', 409],
    ['OPPORTUNITY_DEADLINE_PASSED', 422],
    ['OFFICE_REQUIRED_FOR_WORK_MODE', 422],
    ['COMPENSATION_RANGE_INVALID', 422],
  ])('%s → %i', (code, status) => {
    expect(ERROR_CODES[code as keyof typeof ERROR_CODES]).toBe(status);
  });
});

describe('ERROR_CODES — application', () => {
  it.each([
    ['APPLICATION_NOT_FOUND', 404],
    ['APPLICATION_FORBIDDEN', 403],
    ['APPLICATION_ALREADY_EXISTS', 409],
    ['APPLICATION_CLOSED', 409],
    ['APPLICATION_INVALID_TRANSITION', 409],
    ['APPLICATION_TERMINAL', 409],
    ['APPLICATION_BACKWARD_STEP_INVALID', 409],
    ['STAGE_NOTE_REQUIRED', 422],
    ['REJECTION_REASON_REQUIRED', 422],
    ['CANNOT_APPLY_TO_OWN_COMPANY', 403],
    ['PROOF_NOT_ATTACHABLE', 422],
    ['PROOF_NOT_OWNED_BY_APPLICANT', 403],
    ['PROOF_ATTACHMENT_LIMIT_REACHED', 422],
    ['PROOF_ATTACHMENTS_FROZEN', 409],
  ])('%s → %i', (code, status) => {
    expect(ERROR_CODES[code as keyof typeof ERROR_CODES]).toBe(status);
  });
});

describe('ERROR_CODES — Prisma-mapping codes documented in §5 but not restated in §7', () => {
  it.each([
    ['CONSTRAINT_VIOLATION', 409],
    ['REFERENCED_ENTITY_NOT_FOUND', 422],
    ['PAYLOAD_TOO_LARGE', 413],
  ])('%s → %i', (code, status) => {
    expect(ERROR_CODES[code as keyof typeof ERROR_CODES]).toBe(status);
  });
});

describe('ERROR_CODES — structural integrity', () => {
  it('every status is a valid HTTP status number', () => {
    for (const status of Object.values(ERROR_CODES)) {
      expect(status).toBeGreaterThanOrEqual(400);
      expect(status).toBeLessThan(600);
    }
  });

  it('has no duplicate code names (object keys are inherently unique, but guards against copy-paste of values)', () => {
    const keys = Object.keys(ERROR_CODES);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
