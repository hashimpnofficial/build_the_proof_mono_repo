import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { describe, it, expect } from 'vitest';
import { sessionOrigin } from '@/middleware/session-origin.js';

const app = express();
app.use(cookieParser(), sessionOrigin(['https://builder.example.com']));
app.post('/refresh', (_req, res) => res.sendStatus(204));
describe('cookie session origin', () => {
  it('allows an exact trusted origin', async () => {
    expect((await request(app).post('/refresh').set('Cookie','refreshToken=x').set('Origin','https://builder.example.com')).status).toBe(204);
  });
  it.each(['https://evil.example.com','null','https://builder.example.com.evil.test'])('rejects untrusted origin %s', async origin => {
    expect((await request(app).post('/refresh').set('Cookie','refreshToken=x').set('Origin',origin)).status).toBe(403);
  });
  it('rejects a cookie without origin evidence but allows non-cookie clients', async () => {
    expect((await request(app).post('/refresh').set('Cookie','refreshToken=x')).status).toBe(403);
    expect((await request(app).post('/refresh')).status).toBe(204);
  });
  it('accepts a trusted Referer only when Origin is absent', async () => {
    expect((await request(app).post('/refresh').set('Cookie','refreshToken=x').set('Referer','https://builder.example.com/login')).status).toBe(204);
    expect((await request(app).post('/refresh').set('Cookie','refreshToken=x').set('Origin','null').set('Referer','https://builder.example.com/login')).status).toBe(403);
  });
});
