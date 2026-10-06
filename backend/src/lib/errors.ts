import { Prisma } from '@prisma/client';
import type { ErrorCode } from '@/lib/error-codes.js';

export abstract class AppError extends Error {
  abstract readonly status: number;

  constructor(
    readonly code: ErrorCode,
    readonly details?: Record<string, unknown>,
  ) {
    super(code);
    this.name = new.target.name;
  }
}

export class BadRequestError extends AppError {
  readonly status = 400;
}

export class ValidationError extends AppError {
  readonly status = 422;
}

export class UnauthenticatedError extends AppError {
  readonly status = 401;
}

export class ForbiddenError extends AppError {
  readonly status = 403;
}

export class NotFoundError extends AppError {
  readonly status = 404;
}

export class ConflictError extends AppError {
  readonly status = 409;
}

export class GoneError extends AppError {
  readonly status = 410;
}

export class PayloadTooLargeError extends AppError {
  readonly status = 413;
}

export class RateLimitError extends AppError {
  readonly status = 429;
}

export class ServiceUnavailableError extends AppError {
  readonly status = 503;
}

// Same meta.target shape middleware/error-handler.ts's mapPrismaError relies on —
// an array of column names for a `@unique` field. Used where a caller needs to
// retry a specific constraint itself (e.g. slug generation) rather than letting
// the global handler turn every P2002 into a flat CONSTRAINT_VIOLATION.
export function isUniqueConstraintOn(err: unknown, column: string): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') return false;
  const target = err.meta?.target;
  if (typeof target === 'string') return target === column;
  if (Array.isArray(target)) return target.includes(column);
  return false;
}
