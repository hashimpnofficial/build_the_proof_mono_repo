import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodSchema } from 'zod';
import { ValidationError } from '@/lib/errors.js';

export interface ValidateSchemas {
  params?: ZodSchema;
  query?: ZodSchema;
  body?: ZodSchema;
}

const SOURCES = ['params', 'query', 'body'] as const;

export function validate(schemas: ValidateSchemas): RequestHandler {
  return function validateMiddleware(req: Request, _res: Response, next: NextFunction): void {
    const fieldErrors: Record<string, string[]> = {};

    for (const source of SOURCES) {
      const schema = schemas[source];
      if (!schema) continue;

      const result = schema.safeParse(req[source]);
      if (result.success) {
        req[source] = result.data;
      } else {
        for (const issue of result.error.issues) {
          if (issue.code === 'unrecognized_keys') {
            for (const key of issue.keys) {
              const path = [source === 'body' ? null : source, key].filter(Boolean).join('.');
              (fieldErrors[path] ??= []).push(`Unrecognized key: '${key}'`);
            }
            continue;
          }
          const path = [source === 'body' ? null : source, ...issue.path].filter(Boolean).join('.');
          (fieldErrors[path] ??= []).push(issue.message);
        }
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      next(new ValidationError('VALIDATION_FAILED', { fieldErrors }));
      return;
    }

    next();
  };
}
