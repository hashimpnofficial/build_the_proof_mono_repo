import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { AppError } from '@/lib/errors.js';
import type { ErrorCode } from '@/lib/error-codes.js';
import { getRequestId } from '@/middleware/request-context.js';
import { captureError, shouldCapture } from '@/lib/sentry.js';

// Safe, client-facing messages for every error code the API emits.
// Internal implementation details, DB error text, and stack traces
// must never appear here — this is what clients see.
const GENERIC_MESSAGES: Partial<Record<ErrorCode, string>> = {
  // Generic
  VALIDATION_FAILED: 'The request contains invalid fields.',
  MALFORMED_JSON: 'The request body is not valid JSON.',
  INVALID_CURSOR: 'The pagination cursor is invalid or expired.',
  UNAUTHENTICATED: 'Authentication is required.',
  PASSWORD_RESET_EXPIRED: 'This password reset link has expired or already been used. Request a new link.',
  EMAIL_CHANGE_EXPIRED: 'This email confirmation link has expired or already been used. Request the change again.',
  EMAIL_CHANGE_UNAVAILABLE: 'Your email is managed by your Google sign-in, so it cannot be changed here.',
  TOKEN_EXPIRED: 'Your session has expired. Please log in again.',
  FORBIDDEN: 'You do not have permission to perform this action.',
  NOT_FOUND: 'The requested resource was not found.',
  RATE_LIMITED: 'Too many requests. Please try again later.',
  INTERNAL_ERROR: 'An unexpected error occurred.',
  CONCURRENT_MODIFICATION: 'This resource was modified by another request. Please retry.',
  SERVICE_UNAVAILABLE: 'A required service is currently unavailable.',
  PAYLOAD_TOO_LARGE: 'The request body is too large.',
  CONSTRAINT_VIOLATION: 'This request conflicts with an existing record.',
  REFERENCED_ENTITY_NOT_FOUND: 'A referenced record does not exist.',

  // Auth
  EMAIL_ALREADY_REGISTERED: 'An account with this email already exists.',
  INVALID_CREDENTIALS: 'Invalid email or password.',
  REFRESH_TOKEN_INVALID: 'Your session is invalid or has expired. Please log in again.',
  REFRESH_TOKEN_REUSED: 'Your session has been invalidated for security reasons. Please log in again.',
  REFRESH_IN_PROGRESS: 'Another request is refreshing your session. Please retry.',
  ACCOUNT_SUSPENDED: 'This account has been suspended. Please contact support.',
  SOLE_COMPANY_OWNER: 'Delete your company (or transfer its ownership) before deleting your account.',
  TWO_FACTOR_REQUIRED: 'Enter the verification code from your authenticator app.',
  TWO_FACTOR_INVALID: 'That verification code is not correct.',
  PASSWORD_TOO_WEAK: 'That password is too common or too easy to guess. Choose a longer or less predictable one.',
  OAUTH_NOT_CONFIGURED: 'Google sign-in is not available at this time.',
  INVALID_OAUTH_CODE: 'The Google sign-in could not be completed. Please try again.',

  // Files
  FILE_TYPE_NOT_ALLOWED: 'This file type is not allowed.',
  FILE_TOO_LARGE: 'The file exceeds the maximum allowed size.',
  PROOF_STORAGE_QUOTA_EXCEEDED: 'The storage quota for this proof has been reached.',
  UPLOAD_NOT_COMPLETED: 'The file upload was not completed. Please try again.',
  FILE_CONTENT_MISMATCH: 'The file content does not match the declared type.',
  FILE_SIZE_MISMATCH: 'The uploaded file size does not match the declared size.',
  IMAGE_TOO_SMALL: 'The image does not meet the minimum dimensions.',
  FILE_IN_USE: 'This file cannot be deleted because it is currently in use.',

  // Proof
  PROOF_NOT_FOUND: 'The requested proof was not found.',
  PROOF_FORBIDDEN: 'You do not have permission to access this proof.',
  PROOF_NOT_EDITABLE: 'This proof cannot be edited in its current state.',
  PROOF_INVALID_TRANSITION: 'This status change is not permitted.',
  PROOF_TRANSITION_BLOCKED: 'This proof cannot be submitted in its current state.',
  PROOF_ALREADY_CLAIMED: 'This proof has already been claimed by another reviewer.',
  PROOF_NOT_CLAIMED_BY_YOU: 'This proof is not claimed by you.',
  PROOF_DELETE_NOT_ALLOWED: 'This proof cannot be deleted. You may archive it instead.',
  PROOF_FEATURED_LIMIT_REACHED: 'The maximum number of featured proofs has been reached.',
  PROOF_FEATURE_LIMIT_EXCEEDED: 'The maximum number of featured proofs has been reached.',
  PROOF_EVIDENCE_LIMIT_REACHED: 'The maximum number of evidence items for this proof has been reached.',
  PROOF_SLUG_TAKEN: 'A proof with this URL already exists.',
  REVIEW_REASON_REQUIRED: 'A reason is required for this review action.',
  ALREADY_SAVED: 'You have already saved this proof.',
  CANNOT_SAVE_OWN_PROOF: 'You cannot save your own proof.',
  CANNOT_FOLLOW_SELF: 'You cannot follow yourself.',
  CANNOT_MESSAGE_SELF: 'You cannot message yourself.',
  REQUEST_PENDING: 'Wait for this builder to accept your message before sending another.',
  PROOF_ANALYTICS_FORBIDDEN: 'You do not have permission to view analytics for this proof.',
  CANNOT_CREATE_PROOF: 'You do not have permission to create a proof.',
  CANNOT_EDIT_PROOF: 'You do not have permission to edit this proof.',
  CANNOT_DELETE_PROOF: 'You do not have permission to delete this proof.',
  CANNOT_READ_PROOF: 'You do not have permission to read this proof.',
  CANNOT_SUBMIT_PROOF: 'You do not have permission to submit this proof.',
  FAILED_TO_GENERATE_UNIQUE_SLUG: 'A unique URL could not be generated for this proof. Please try a different title.',
  EVIDENCE_NOT_FOUND: 'The requested evidence item was not found.',
  EVIDENCE_LIST_LENGTH_MISMATCH: 'The provided evidence list does not match the current evidence count.',
  PROOF_INCOMPLETE: 'The proof is missing required fields and cannot be submitted.',

  // GitHub import
  GITHUB_NOT_CONFIGURED: 'GitHub import is not available right now.',
  GITHUB_NOT_CONNECTED: 'Connect your GitHub account first.',
  GITHUB_RECONNECT_REQUIRED: 'GitHub no longer accepts this connection. Please reconnect your GitHub account.',
  GITHUB_REPO_NOT_FOUND: 'That repository was not found, or your GitHub account cannot read it.',
  GITHUB_RATE_LIMITED: 'GitHub is limiting requests right now. Please try again in a few minutes.',
  GITHUB_UNAVAILABLE: 'GitHub could not be reached. Please try again.',
  GITHUB_STATE_INVALID: 'The GitHub sign-in link expired. Please start again.',

  // Builder profile
  PROFILE_NOT_FOUND: 'The requested profile was not found.',
  PROFILE_ALREADY_EXISTS: 'A profile already exists for this account.',
  USERNAME_TAKEN: 'This username is already taken.',
  USERNAME_IMMUTABLE: 'Your username cannot be changed once set.',
  USERNAME_RESERVED: 'This username is reserved and cannot be used.',
  RESUME_NOT_FOUND: 'The requested resume was not found.',
  INVALID_SKILL_CATEGORY: 'The selected skill category is invalid or inactive.',
  SKILL_NOT_AVAILABLE: 'This skill has been retired and cannot be added. Pick another name.',
  CATEGORY_NOT_AVAILABLE: 'This category has been retired and cannot be added. Pick another name.',
  INVALID_PROOF_TEMPLATE: 'The selected proof template is invalid or inactive.',
  MUST_BE_BUILDER: 'This action requires a builder account.',

  // Company
  MUST_BE_ADMIN: 'This action requires platform administrator access.',
  COMPANY_NOT_FOUND: 'The requested company was not found.',
  COMPANY_FORBIDDEN: 'You do not have permission to access this company.',
  COMPANY_SLUG_TAKEN: 'A company with this URL already exists.',
  COMPANY_SLUG_IMMUTABLE: 'The company URL cannot be changed after an opportunity has been published.',
  COMPANY_NOT_VERIFIED: 'This action requires a verified company.',
  COMPANY_SUSPENDED: 'This company has been suspended.',
  COMPANY_VERIFICATION_NOT_SUBMITTABLE: 'The verification request cannot be submitted in its current state.',
  COMPANY_VERIFICATION_INCOMPLETE: 'The verification request is missing required information.',
  VERIFICATION_REASON_REQUIRED: 'A reason is required for this verification decision.',
  MEMBER_ALREADY_EXISTS: 'This person is already a member of the company.',
  MEMBER_NOT_FOUND: 'The requested member was not found.',
  COMPANY_OWNER_CONFLICT: 'A company can only have one owner.',
  COMPANY_HAS_ACTIVE_APPLICATIONS: 'This company cannot be deleted while it has active applications.',
  LAST_OWNER_CANNOT_BE_REMOVED: 'The last owner of a company cannot be removed.',
  CANNOT_GRANT_OWNER: 'You do not have permission to grant owner access.',
  INVITE_NOT_FOUND: 'The invite was not found or has expired.',
  INVITE_EXPIRED: 'This invite has expired.',
  INVITE_ALREADY_ACCEPTED: 'This invite has already been accepted.',
  INVITE_ALREADY_PENDING: 'A pending invite already exists for this email address.',
  INVITE_EMAIL_MISMATCH: 'This invite was sent to a different email address.',
  PRIMARY_OFFICE_CONFLICT: 'Only one office can be set as the primary office.',
  OFFICE_IN_USE: 'This office cannot be removed while it is referenced by active opportunities.',

  // Opportunity
  OPPORTUNITY_NOT_FOUND: 'The requested opportunity was not found.',
  OPPORTUNITY_FORBIDDEN: 'You do not have permission to access this opportunity.',
  OPPORTUNITY_INVALID_TRANSITION: 'This status change is not permitted for this opportunity.',
  OPPORTUNITY_INCOMPLETE: 'The opportunity is missing required fields.',
  OPPORTUNITY_FIELD_FROZEN: 'This field cannot be changed after the opportunity has been published.',
  OPPORTUNITY_DEADLINE_PASSED: 'The application deadline for this opportunity has passed.',
  OFFICE_REQUIRED_FOR_WORK_MODE: 'An office location is required for this work mode.',
  COMPENSATION_RANGE_INVALID: 'The compensation range is invalid.',

  // Application
  APPLICATION_NOT_FOUND: 'The requested application was not found.',
  APPLICATION_FORBIDDEN: 'You do not have permission to access this application.',
  APPLICATION_ALREADY_EXISTS: 'You have already applied to this opportunity.',
  APPLICATION_CLOSED: 'Applications for this opportunity are no longer accepted.',
  APPLICATION_INVALID_TRANSITION: 'This status change is not permitted for this application.',
  APPLICATION_TERMINAL: 'This application has reached a final state and cannot be modified.',
  APPLICATION_BACKWARD_STEP_INVALID: 'Applications cannot be moved to a previous stage.',
  STAGE_NOTE_REQUIRED: 'A note is required when moving an application to a previous stage.',
  REJECTION_REASON_REQUIRED: 'A reason is required when rejecting an application.',
  CANNOT_APPLY_TO_OWN_COMPANY: 'You cannot apply to an opportunity at your own company.',
  PROOF_NOT_ATTACHABLE: 'This proof cannot be attached. Finish the proof (title, summary, description, skills and evidence) and make sure it is not archived.',
  PROOF_NOT_OWNED_BY_APPLICANT: 'You can only attach proofs that you own.',
  PROOF_ATTACHMENT_LIMIT_REACHED: 'The maximum number of proof attachments has been reached.',
  PROOF_ATTACHMENTS_FROZEN: 'Proof attachments cannot be modified at this application stage.',
  TOO_MANY_PROOFS_ATTACHED: 'Too many proofs are attached to this application.',
  CANNOT_WITHDRAW_TERMINAL_APPLICATION: 'A hired or rejected application cannot be withdrawn.',
  INTERVIEW_NOT_FOUND: 'The requested interview was not found.',
};

function messageFor(code: ErrorCode): string {
  return GENERIC_MESSAGES[code] ?? 'The request could not be completed.';
}

function isEntityTooLargeError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.too.large';
}

/** body-parser raises this for a body that is not valid JSON; it is the client's mistake, not ours. */
function isMalformedJsonError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.parse.failed';
}

// Per validation-and-errors.md §5: constraints are load-bearing (uniqueness, capacity,
// single-owner) rather than checked application-side, so Prisma errors are expected
// control flow here, not surprises. Extended per-module as new constraints land.
//
// Keyed on Prisma's actual P2002 `meta.target` shape, verified empirically against
// this schema/version: an array of column names for a `@unique` field (joined here,
// e.g. `email`), or the raw SQL expression for a hand-written index (e.g. `lower(email)`)
// — not the Postgres constraint name a naive reading of "target" might suggest.
const CONSTRAINT_CODES: Record<string, ErrorCode> = {
  email: 'EMAIL_ALREADY_REGISTERED',
  'lower(email)': 'EMAIL_ALREADY_REGISTERED',
};

function isPrismaKnownError(err: unknown): err is Prisma.PrismaClientKnownRequestError {
  return err instanceof Prisma.PrismaClientKnownRequestError;
}

function constraintNameFromMeta(meta: Record<string, unknown> | undefined): string | undefined {
  const target = meta?.target;
  if (typeof target === 'string') return target;
  if (Array.isArray(target)) return target.join('_');
  return undefined;
}

// Prisma errors that indicate unexpected application state (not routine client errors).
// These are captured to Sentry in addition to being mapped to a safe response.
const SENTRY_WORTHY_PRISMA_CODES = new Set(['P2001', 'P2005', 'P2006', 'P2007', 'P2008', 'P2009', 'P2010', 'P2011', 'P2012', 'P2013', 'P2014', 'P2015', 'P2016', 'P2017', 'P2018', 'P2019', 'P2020', 'P2021', 'P2022', 'P2026', 'P2030', 'P2033']);

function mapPrismaError(
  err: Prisma.PrismaClientKnownRequestError,
  log: Request['log'],
): { status: number; code: ErrorCode } | null {
  switch (err.code) {
    case 'P2002': {
      const constraintName = constraintNameFromMeta(err.meta);
      const code = constraintName ? CONSTRAINT_CODES[constraintName] : undefined;
      if (!code) {
        log.warn({ constraintName }, 'unmapped unique constraint violation');
      }
      return { status: 409, code: code ?? 'CONSTRAINT_VIOLATION' };
    }
    case 'P2003':
      return { status: 422, code: 'REFERENCED_ENTITY_NOT_FOUND' };
    case 'P2025':
      return { status: 404, code: 'NOT_FOUND' };
    case 'P2034':
      return { status: 409, code: 'CONCURRENT_MODIFICATION' };
    default:
      return null;
  }
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = getRequestId();
  const userId = req.auth?.userId;

  if (err instanceof AppError) {
    // Log expected client errors at info; security events at warn.
    const isSecurityEvent = err.code === 'REFRESH_TOKEN_REUSED' || err.code === 'ACCOUNT_SUSPENDED';
    if (isSecurityEvent) {
      req.log.warn({ code: err.code, status: err.status, userId }, 'security event');
    } else {
      req.log.info({ code: err.code, status: err.status, details: err.details }, 'handled error');
    }

    // Capture security-significant events and 5xx AppErrors to Sentry.
    if (shouldCapture(err)) {
      captureError(err, { userId, tags: { errorCode: err.code, httpStatus: err.status } });
    }

    if (err.code === 'REFRESH_IN_PROGRESS') res.setHeader('Retry-After', '1');
    res.status(err.status).json({
      error: { code: err.code, message: messageFor(err.code), details: err.details, requestId },
    });
    return;
  }

  if (isEntityTooLargeError(err)) {
    req.log.info({ code: 'PAYLOAD_TOO_LARGE' }, 'payload too large');
    res.status(413).json({
      error: { code: 'PAYLOAD_TOO_LARGE', message: messageFor('PAYLOAD_TOO_LARGE'), requestId },
    });
    return;
  }

  if (isMalformedJsonError(err)) {
    req.log.info({ code: 'MALFORMED_JSON' }, 'malformed json body');
    res.status(400).json({
      error: { code: 'MALFORMED_JSON', message: messageFor('MALFORMED_JSON'), requestId },
    });
    return;
  }

  if (isPrismaKnownError(err)) {
    const mapped = mapPrismaError(err, req.log);
    if (mapped) {
      req.log.info({ code: mapped.code, prismaCode: err.code }, 'mapped database error');
      // Only capture unexpected Prisma errors, not routine record-not-found or constraint violations.
      if (SENTRY_WORTHY_PRISMA_CODES.has(err.code)) {
        captureError(err, { userId, tags: { prismaCode: err.code, httpStatus: mapped.status } });
      }
      res.status(mapped.status).json({
        error: { code: mapped.code, message: messageFor(mapped.code), requestId },
      });
      return;
    }
    // Unmapped Prisma error — treat as 500 and capture.
    req.log.error({ err, prismaCode: err.code }, 'unmapped database error');
    captureError(err, { userId, tags: { prismaCode: err.code, httpStatus: 500 } });
    res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: messageFor('INTERNAL_ERROR'), requestId },
    });
    return;
  }

  req.log.error({ err }, 'unhandled error');
  captureError(err, { userId, tags: { httpStatus: 500 } });
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: messageFor('INTERNAL_ERROR'),
      requestId,
    },
  });
}
