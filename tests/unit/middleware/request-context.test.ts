import { Writable } from 'node:stream';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createLogger } from '@/lib/logger.js';
import { getRequestId, requestContext } from '@/middleware/request-context.js';

function captureStream() {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });
  return { stream, lines: () => chunks.join('').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) };
}

function buildApp(logger: ReturnType<typeof createLogger>) {
  const app = express();
  app.use(requestContext(logger));
  app.get('/whoami', (req, res) => {
    req.log.info('handling whoami');
    res.json({ requestIdFromAls: getRequestId() });
  });
  return app;
}

describe('requestContext middleware', () => {
  it('returns undefined outside of any request', () => {
    expect(getRequestId()).toBeUndefined();
  });

  it('sets X-Request-Id header and makes the same id available via getRequestId() inside the handler', async () => {
    const { stream } = captureStream();
    const app = buildApp(createLogger({}, stream));

    const res = await request(app).get('/whoami');

    expect(res.status).toBe(200);
    const headerId = res.headers['x-request-id'];
    expect(headerId).toBeTruthy();
    expect(res.body.requestIdFromAls).toBe(headerId);
  });

  it('binds req.log as a child logger that includes the requestId in its output', async () => {
    const { stream, lines } = captureStream();
    const app = buildApp(createLogger({}, stream));

    const res = await request(app).get('/whoami');
    const headerId = res.headers['x-request-id'];

    const entry = lines().find((l) => l.msg === 'handling whoami');
    expect(entry).toBeDefined();
    expect(entry.requestId).toBe(headerId);
  });

  it('assigns a distinct requestId per request', async () => {
    const { stream } = captureStream();
    const app = buildApp(createLogger({}, stream));

    const res1 = await request(app).get('/whoami');
    const res2 = await request(app).get('/whoami');

    expect(res1.headers['x-request-id']).not.toBe(res2.headers['x-request-id']);
  });
});
