import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createHealthRouter } from '@/health/health.routes.js';

function buildApp(checkDb: () => Promise<void>) {
  const app = express();
  app.use(createHealthRouter(checkDb));
  return app;
}

describe('GET /health', () => {
  it('returns 200 { status: "ok" } without checking any dependency', async () => {
    const checkDb = () => Promise.reject(new Error('should never be called'));
    const res = await request(buildApp(checkDb)).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('GET /health/ready', () => {
  it('returns 200 with postgres: ok when the database is reachable', async () => {
    const checkDb = () => Promise.resolve();
    const res = await request(buildApp(checkDb)).get('/health/ready');
    expect(res.status).toBe(200);
    expect(res.body.postgres).toBe('ok');
  });

  it('returns 503 when the database is unreachable', async () => {
    const checkDb = () => Promise.reject(new Error('connection refused'));
    const res = await request(buildApp(checkDb)).get('/health/ready');
    expect(res.status).toBe(503);
  });

  it('does not leak the underlying error message on 503', async () => {
    const checkDb = () => Promise.reject(new Error('secret connection string leaked here'));
    const res = await request(buildApp(checkDb)).get('/health/ready');
    expect(JSON.stringify(res.body)).not.toContain('secret connection string');
  });
});
