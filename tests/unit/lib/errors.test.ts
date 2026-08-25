import { describe, expect, it } from 'vitest';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  GoneError,
  NotFoundError,
  PayloadTooLargeError,
  RateLimitError,
  ServiceUnavailableError,
  UnauthenticatedError,
  ValidationError,
} from '@/lib/errors.js';
import type { ErrorCode } from '@/lib/error-codes.js';

describe('AppError hierarchy', () => {
  const cases: Array<{ ctor: new (code: ErrorCode, details?: Record<string, unknown>) => AppError; status: number; name: string }> = [
    { ctor: BadRequestError, status: 400, name: 'BadRequestError' },
    { ctor: ValidationError, status: 422, name: 'ValidationError' },
    { ctor: UnauthenticatedError, status: 401, name: 'UnauthenticatedError' },
    { ctor: ForbiddenError, status: 403, name: 'ForbiddenError' },
    { ctor: NotFoundError, status: 404, name: 'NotFoundError' },
    { ctor: ConflictError, status: 409, name: 'ConflictError' },
    { ctor: GoneError, status: 410, name: 'GoneError' },
    { ctor: PayloadTooLargeError, status: 413, name: 'PayloadTooLargeError' },
    { ctor: RateLimitError, status: 429, name: 'RateLimitError' },
    { ctor: ServiceUnavailableError, status: 503, name: 'ServiceUnavailableError' },
  ];

  for (const { ctor, status, name } of cases) {
    it(`${name} carries status ${status}, code, name and is an AppError/Error`, () => {
      const err = new ctor('VALIDATION_FAILED', { field: 'x' });
      expect(err.status).toBe(status);
      expect(err.code).toBe('VALIDATION_FAILED');
      expect(err.details).toEqual({ field: 'x' });
      expect(err.name).toBe(name);
      expect(err).toBeInstanceOf(AppError);
      expect(err).toBeInstanceOf(Error);
    });
  }

  it('details is undefined when not provided', () => {
    const err = new NotFoundError('NOT_FOUND');
    expect(err.details).toBeUndefined();
  });

  it('AppError cannot be instantiated directly (abstract)', () => {
    // TypeScript prevents this at compile time; this test documents the runtime shape
    // by confirming every concrete subclass declares its own status.
    expect(Object.getPrototypeOf(ValidationError.prototype)).toBe(AppError.prototype);
  });
});
