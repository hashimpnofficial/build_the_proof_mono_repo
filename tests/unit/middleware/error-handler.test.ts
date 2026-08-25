import { Writable } from 'node:stream';
import 'express-async-errors';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import { createLogger } from '@/lib/logger.js';
import { ConflictError, NotFoundError } from '@/lib/errors.js';
import { requestContext } from '@/middleware/request-context.js';
import { errorHandler } from '@/middleware/error-handler.js';

function prismaError(code: string, meta: Record<string, unknown> = {}) {
  return new Prisma.PrismaClientKnownRequestError('simulated prisma error', {
    code,
    clientVersion: '5.22.0',
    meta,
  });
}

function buildApp() {
  const app = express();
  app.use(requestContext(createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }))));

  app.get('/not-found', () => {
    throw new NotFoundError('PROOF_NOT_FOUND');
  });
  app.get('/conflict-with-details', () => {
    throw new ConflictError('PROOF_ALREADY_CLAIMED', { from: 'A', to: 'B' });
  });
  app.get('/boom', () => {
    throw new Error('something broke internally: password=hunter2');
  });
  app.get('/boom-async', async () => {
    await Promise.resolve();
    throw new Error('async failure');
  });
  app.get('/prisma/unique-mapped', () => {
    throw prismaError('P2002', { target: ['email'] });
  });
  app.get('/prisma/unique-unmapped', () => {
    throw prismaError('P2002', { target: ['some_unmapped_constraint'] });
  });
  app.get('/prisma/fk', () => {
    throw prismaError('P2003');
  });
  app.get('/prisma/not-found', () => {
    throw prismaError('P2025');
  });
  app.get('/prisma/deadlock', () => {
    throw prismaError('P2034');
  });

  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  it('maps an AppError to its declared status and envelope', async () => {
    const res = await request(buildApp()).get('/not-found');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('PROOF_NOT_FOUND');
    expect(typeof res.body.error.message).toBe('string');
    expect(res.body.error.requestId).toBeTruthy();
  });

  it('includes details on the AppError when provided', async () => {
    const res = await request(buildApp()).get('/conflict-with-details');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROOF_ALREADY_CLAIMED');
    expect(res.body.error.details).toEqual({ from: 'A', to: 'B' });
  });

  it('maps an unhandled exception to 500 with only code, message, requestId — no stack, no exception message', async () => {
    const res = await request(buildApp()).get('/boom');
    expect(res.status).toBe(500);
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message', 'requestId']);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('hunter2');
    expect(raw).not.toContain('something broke internally');
    expect(raw.toLowerCase()).not.toContain('.ts:');
    expect(raw).not.toContain('at ');
  });

  it('maps an unhandled exception thrown from an async handler to 500 with the same safe envelope', async () => {
    const res = await request(buildApp()).get('/boom-async');
    expect(res.status).toBe(500);
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message', 'requestId']);
    expect(JSON.stringify(res.body)).not.toContain('async failure');
  });

  it('every error response carries the requestId from the current request', async () => {
    const res = await request(buildApp()).get('/boom');
    expect(res.body.error.requestId).toBeTruthy();
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('maps P2002 on a known constraint name to its registered code and 409', async () => {
    const res = await request(buildApp()).get('/prisma/unique-mapped');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_ALREADY_REGISTERED');
  });

  it('maps P2002 on an unmapped constraint to a generic 409 CONSTRAINT_VIOLATION', async () => {
    const res = await request(buildApp()).get('/prisma/unique-unmapped');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONSTRAINT_VIOLATION');
  });

  it('maps P2003 (foreign key violation) to 422 REFERENCED_ENTITY_NOT_FOUND', async () => {
    const res = await request(buildApp()).get('/prisma/fk');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('REFERENCED_ENTITY_NOT_FOUND');
  });

  it('maps P2025 (record not found) to 404 NOT_FOUND', async () => {
    const res = await request(buildApp()).get('/prisma/not-found');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('maps P2034 (write conflict) to 409 CONCURRENT_MODIFICATION', async () => {
    const res = await request(buildApp()).get('/prisma/deadlock');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONCURRENT_MODIFICATION');
  });

  it('a mapped Prisma error response also carries only code, message, requestId (no meta leakage)', async () => {
    const res = await request(buildApp()).get('/prisma/unique-mapped');
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message', 'requestId']);
  });
});
