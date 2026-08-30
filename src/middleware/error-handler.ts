import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { AppError } from '@/lib/errors.js';
import type { ErrorCode } from '@/lib/error-codes.js';
import { getRequestId } from '@/middleware/request-context.js';

const GENERIC_MESSAGES: Partial<Record<ErrorCode, string>> = {
  VALIDATION_FAILED: 'The request contains invalid fields.',
  UNAUTHENTICATED: 'Authentication is required.',
  FORBIDDEN: 'You do not have permission to perform this action.',
  NOT_FOUND: 'The requested resource was not found.',
  RATE_LIMITED: 'Too many requests. Please try again later.',
  INTERNAL_ERROR: 'An unexpected error occurred.',
  CONCURRENT_MODIFICATION: 'This resource was modified by another request. Please retry.',
  SERVICE_UNAVAILABLE: 'A required service is currently unavailable.',
  PAYLOAD_TOO_LARGE: 'The request body is too large.',
  EMAIL_ALREADY_REGISTERED: 'An account with this email already exists.',
  CONSTRAINT_VIOLATION: 'This request conflicts with an existing record.',
  REFERENCED_ENTITY_NOT_FOUND: 'A referenced record does not exist.',
  INVALID_CREDENTIALS: 'Invalid email or password.',
};

function messageFor(code: ErrorCode): string {
  return GENERIC_MESSAGES[code] ?? 'The request could not be completed.';
}

function isEntityTooLargeError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.too.large';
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

  if (err instanceof AppError) {
    req.log.info({ code: err.code, status: err.status, details: err.details }, 'handled error');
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

  if (isPrismaKnownError(err)) {
    const mapped = mapPrismaError(err, req.log);
    if (mapped) {
      req.log.info({ code: mapped.code }, 'mapped database error');
      res.status(mapped.status).json({
        error: { code: mapped.code, message: messageFor(mapped.code), requestId },
      });
      return;
    }
  }

  req.log.error({ err }, 'unhandled error');
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: messageFor('INTERNAL_ERROR'),
      requestId,
    },
  });
}
