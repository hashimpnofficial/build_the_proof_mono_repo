import express from 'express';
import request from 'supertest';
import { Writable } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '@/lib/logger.js';
import { requestContext } from '@/middleware/request-context.js';
import type { StorageService } from '@/lib/storage/storage.service.js';
const db = vi.hoisted(() => ({findById: vi.fn(), findByIds: vi.fn()}));
vi.mock('@/modules/file/file.repository.js', () => db);
import { createFileService } from '@/modules/file/file.service.js';
const sign = vi.fn(async (key: string) => `https://storage.test/${key}`);
const files = createFileService({storage: {createSignedReadUrl: sign} as unknown as StorageService, bucket:'test', publicUrlTtlSeconds:3600, privateUrlTtlSeconds:300});
beforeEach(() => {vi.clearAllMocks();db.findByIds.mockImplementation(async (ids:string[]) => ids.map(id => ({id, key:id, status:'READY'})));});
describe('request-scoped media resolution', () => {
  it('batches unique missing IDs and signs repeated objects once per request', async () => {
    const app=express();app.use(requestContext(createLogger({},new Writable({write(_c,_e,cb){cb();}}))));
    app.get('/',async (_req,res)=>res.json(await Promise.all(['a','b','a'].map(id=>files.resolveUrl(id)))));
    expect((await request(app).get('/')).body).toEqual(['https://storage.test/a','https://storage.test/b','https://storage.test/a']);
    expect(db.findByIds).toHaveBeenCalledTimes(1);expect(sign).toHaveBeenCalledTimes(2);expect(db.findById).not.toHaveBeenCalled();
    await request(app).get('/');expect(db.findByIds).toHaveBeenCalledTimes(2);
  });
  it('uses loaded objects without a lookup and preserves READY and TTL checks', async () => {
    expect(await files.resolveUrlFromObject({id:'a',key:'private',status:'PENDING'},true)).toBeNull();
    expect(sign).not.toHaveBeenCalled();
    await files.resolveUrlFromObject({id:'a',key:'private',status:'READY'},true);
    expect(sign).toHaveBeenCalledWith('private',300);
    expect(db.findById).not.toHaveBeenCalled();expect(db.findByIds).not.toHaveBeenCalled();
  });
});
