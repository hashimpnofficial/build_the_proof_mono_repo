import express from 'express';
import request from 'supertest';
import { describe,expect,it } from 'vitest';
import { routes } from '@/routes.js';

// The global administrator API was retired. Audit persistence is tested in
// modules/audit/audit.repository.test.ts and audit.service.test.ts.
describe('retired global audit endpoint',()=>{
  const app=express();app.use('/api/v1',routes);
  it('has no anonymous or authenticated route',async()=>{
    expect((await request(app).get('/api/v1/audit-logs')).status).toBe(404);
    expect((await request(app).get('/api/v1/audit-logs').set('Authorization','Bearer retired')).status).toBe(404);
  });
});
