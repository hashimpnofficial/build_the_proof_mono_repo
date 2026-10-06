import { promises as fs } from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import { verifyLocalSignature } from '@/lib/storage/local-signature.js';

export interface LocalStorageRoutesConfig {
  rootDir: string;
  secret: string;
}

function verifyQuery(method: string, key: string, query: Record<string, unknown>, secret: string): boolean {
  const exp = Number(query.exp);
  const sig = typeof query.sig === 'string' ? query.sig : '';
  if (!Number.isFinite(exp)) return false;
  return verifyLocalSignature(method, key, exp, sig, secret);
}

// @types/express@5 (paired with the express@4 runtime per technical-design.md §12)
// types a bare `/*` wildcard's capture differently than Express 4 actually
// produces it at runtime; this normalizes either shape to the captured string.
function wildcardParam(params: unknown): string {
  const value = (params as Record<string, unknown>)['0'] ?? (params as Record<string, unknown>)[''];
  return Array.isArray(value) ? value.join('/') : String(value ?? '');
}

// Dev/CI stand-in for S3: gives the local driver the same presign → PUT → GET
// contract a real bucket has, so client code never needs to know which is in use.
export function createLocalStorageRoutes(config: LocalStorageRoutesConfig): Router {
  const router = Router();

  router.put(
    '/*',
    express.raw({ type: () => true, limit: '30mb' }),
    async (req, res) => {
      const key = wildcardParam(req.params);
      if (!verifyQuery('PUT', key, req.query as Record<string, unknown>, config.secret)) {
        res.status(403).end();
        return;
      }

      const filePath = path.join(config.rootDir, key);
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, req.body as Buffer);
      await fs.writeFile(
        `${filePath}.meta.json`,
        JSON.stringify({ contentType: req.headers['content-type'] ?? 'application/octet-stream' }),
      );
      res.status(200).end();
    },
  );

  router.get('/*', async (req, res) => {
    const key = wildcardParam(req.params);
    if (!verifyQuery('GET', key, req.query as Record<string, unknown>, config.secret)) {
      res.status(403).end();
      return;
    }

    const filePath = path.join(config.rootDir, key);
    try {
      const metaRaw = await fs.readFile(`${filePath}.meta.json`, 'utf-8').catch(() => '{}');
      const meta = JSON.parse(metaRaw) as { contentType?: string };
      const data = await fs.readFile(filePath);
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Content-Type', meta.contentType ?? 'application/octet-stream');
      res.status(200).send(data);
    } catch {
      res.status(404).end();
    }
  });

  return router;
}
