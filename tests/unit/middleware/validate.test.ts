import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ValidationError } from '@/lib/errors.js';
import { markdownText, shortText } from '@/lib/validators.js';
import { validate } from '@/middleware/validate.js';

function buildApp(schemas: Parameters<typeof validate>[0]) {
  const app = express();
  app.use(express.json());
  app.get('/items/:id', validate(schemas), (req, res) => {
    res.json({ params: req.params, query: req.query });
  });
  app.post('/items/:id', validate(schemas), (req, res) => {
    res.json({ params: req.params, query: req.query, body: req.body });
  });
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof ValidationError) {
      res.status(err.status).json({ error: { code: err.code, details: err.details } });
      return;
    }
    res.status(500).json({ error: { code: 'INTERNAL_ERROR' } });
  });
  return app;
}

describe('validate middleware', () => {
  it('calls next() and passes through when there is nothing to validate', async () => {
    const app = buildApp({});
    const res = await request(app).get('/items/abc');
    expect(res.status).toBe(200);
  });

  it('rejects an invalid params field with 422 VALIDATION_FAILED naming the params field', async () => {
    const app = buildApp({ params: z.object({ id: z.string().uuid() }) });
    const res = await request(app).get('/items/not-a-uuid');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(res.body.error.details.fieldErrors['params.id']).toBeDefined();
  });

  it('rejects an invalid query field, prefixing the field path with "query."', async () => {
    const app = buildApp({ query: z.object({ limit: z.coerce.number().max(100) }).strict() });
    const res = await request(app).get('/items/abc').query({ limit: '999' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.fieldErrors['query.limit']).toBeDefined();
  });

  it('rejects an invalid body field with no source prefix on the field path', async () => {
    const app = buildApp({ body: z.object({ title: z.string().min(5) }).strict() });
    const res = await request(app).post('/items/abc').send({ title: 'hi' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.fieldErrors.title).toBeDefined();
    expect(res.body.error.details.fieldErrors['body.title']).toBeUndefined();
  });

  it('rejects an unknown key in a .strict() body schema', async () => {
    const app = buildApp({ body: z.object({ title: z.string().min(1) }).strict() });
    const res = await request(app).post('/items/abc').send({ title: 'ok', extra: 'nope' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.fieldErrors.extra).toBeDefined();
  });

  it('reports failures from all three sources in one response', async () => {
    const app = buildApp({
      params: z.object({ id: z.string().uuid() }),
      query: z.object({ limit: z.coerce.number().max(10) }).strict(),
      body: z.object({ title: z.string().min(5) }).strict(),
    });
    const res = await request(app).post('/items/not-a-uuid').query({ limit: '999' }).send({ title: 'hi' });
    expect(res.status).toBe(422);
    const fieldErrors = res.body.error.details.fieldErrors;
    expect(fieldErrors['params.id']).toBeDefined();
    expect(fieldErrors['query.limit']).toBeDefined();
    expect(fieldErrors.title).toBeDefined();
  });

  it('replaces req.body/query/params with the parsed, typed, stripped value on success', async () => {
    const app = buildApp({
      body: z.object({ limit: z.coerce.number() }).strict(),
    });
    const res = await request(app).post('/items/abc').send({ limit: '42' });
    expect(res.status).toBe(200);
    expect(res.body.body.limit).toBe(42);
  });

  it('AC-3: rejects a whitespace-only required string field — .trim() runs before min()', async () => {
    const app = buildApp({ body: z.object({ title: shortText(160) }).strict() });
    const res = await request(app).post('/items/abc').send({ title: '   ' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.fieldErrors.title).toBeDefined();
  });

  it('AC-4: rejects a markdown field containing a script tag outright, not sanitized', async () => {
    const app = buildApp({ body: z.object({ description: markdownText(1000) }).strict() });
    const res = await request(app)
      .post('/items/abc')
      .send({ description: '<script>alert(1)</script>' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.fieldErrors.description).toBeDefined();
  });
});
