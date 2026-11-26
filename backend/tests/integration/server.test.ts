import { Writable } from 'node:stream';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createLogger } from '@/lib/logger.js';
import { loadEnv } from '@/config/env.js';
import { createServer } from '@/server.js';

function silentLogger() {
  return createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }));
}

function testEnv(overrides: Record<string, string> = {}) {
  return loadEnv({
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    CORS_ORIGINS: 'https://allowed.example.com',
    ...overrides,
  } as NodeJS.ProcessEnv);
}

function buildApp(checkDb: () => Promise<void> = () => Promise.resolve()) {
  return createServer({ env: testEnv(), logger: silentLogger(), checkDb });
}

describe('createServer', () => {
  it('applies helmet security headers and hides X-Powered-By', async () => {
    const res = await request(buildApp()).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('sets a request id header on every response via request-context', async () => {
    const res = await request(buildApp()).get('/health');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('reflects an allowed CORS origin in Access-Control-Allow-Origin', async () => {
    const res = await request(buildApp())
      .get('/health')
      .set('Origin', 'https://allowed.example.com');
    expect(res.headers['access-control-allow-origin']).toBe('https://allowed.example.com');
  });

  it('lets browsers cache a preflight for 10 minutes', async () => {
    const res = await request(buildApp())
      .options('/health')
      .set('Origin', 'https://allowed.example.com')
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'authorization');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-max-age']).toBe('600');
  });

  it('does not reflect a disallowed CORS origin', async () => {
    const res = await request(buildApp())
      .get('/health')
      .set('Origin', 'https://evil.example.com');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('mounts an empty router at /api/v1 (no domain routes yet)', async () => {
    const res = await request(buildApp()).get('/api/v1/anything');
    expect(res.status).toBe(404);
  });

  it('rejects a JSON body over the 1MB limit with 413 and the safe error envelope', async () => {
    const bigString = 'x'.repeat(1024 * 1024 + 1024);
    const res = await request(buildApp())
      .post('/api/v1/echo')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ data: bigString }));

    expect(res.status).toBe(413);
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message', 'requestId']);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('accepts a JSON body under the 1MB limit', async () => {
    const res = await request(buildApp())
      .post('/api/v1/echo')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ data: 'small' }));

    // No route is mounted yet, so this 404s — but crucially it is not rejected for size.
    expect(res.status).toBe(404);
  });
});
