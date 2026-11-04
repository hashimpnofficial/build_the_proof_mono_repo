import { Writable } from 'node:stream';
import express, { Router } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '@/config/env.js';
import { createLogger } from '@/lib/logger.js';
import { createServer } from '@/server.js';

const ALLOWED = 'https://app.example.com';

function buildApp() {
  const env = loadEnv({
    DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/test',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
    CORS_ORIGINS: ALLOWED,
    RATE_LIMIT_WINDOW_MS: '60000',
    RATE_LIMIT_MAX: '100000',
  } as NodeJS.ProcessEnv);
  const routes = Router();
  routes.post('/echo', express.json(), (req, res) => {
    res.json({ ok: true, body: req.body });
  });
  const logger = createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }));
  return createServer({ env, logger, checkDb: async () => {}, routes });
}

describe('server hardening (BTP-QA-002, BTP-QA-011)', () => {
  const app = buildApp();

  it('answers an allowed origin with CORS headers', async () => {
    const res = await request(app).options('/api/v1/echo').set('Origin', ALLOWED).set('Access-Control-Request-Method', 'POST');
    expect(res.status).toBeLessThan(300);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
  });

  it('refuses an unlisted origin without raising a server error', async () => {
    const res = await request(app).options('/api/v1/echo').set('Origin', 'https://evil.example.com').set('Access-Control-Request-Method', 'POST');
    expect(res.status).toBeLessThan(500);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns 400 MALFORMED_JSON for a broken JSON body', async () => {
    const res = await request(app).post('/api/v1/echo').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
    expect(JSON.stringify(res.body)).not.toMatch(/SyntaxError|at JSON\.parse/);
  });

  it('still parses valid JSON', async () => {
    const res = await request(app).post('/api/v1/echo').send({ hello: 'world' });
    expect(res.status).toBe(200);
    expect(res.body.body).toEqual({ hello: 'world' });
  });

  it('returns a JSON 404 for an unknown route instead of an HTML page', async () => {
    const res = await request(app).get('/api/v1/nonexistent');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
