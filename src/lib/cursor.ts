import { BadRequestError } from '@/lib/errors.js';

// Cursor encoding is deliberately opaque to clients (api/conventions.md §5):
// base64url of a JSON object. Any change here does not break clients as long
// as decodeCursor keeps accepting what encodeCursor produces.
export function encodeCursor<T>(value: T): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

export function decodeCursor<T>(cursor: string): T {
  let json: string;
  try {
    json = Buffer.from(cursor, 'base64url').toString('utf8');
  } catch {
    throw new BadRequestError('INVALID_CURSOR');
  }

  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new BadRequestError('INVALID_CURSOR');
  }

  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestError('INVALID_CURSOR');
  }

  return value as T;
}
