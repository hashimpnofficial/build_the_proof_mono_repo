import { Router } from 'express';

export type CheckDb = () => Promise<void>;

export function createHealthRouter(checkDb: CheckDb): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  router.get('/health/ready', async (req, res) => {
    try {
      await checkDb();
      res.status(200).json({ status: 'ok', postgres: 'ok' });
    } catch (err) {
      req.log?.warn({ err }, 'readiness check failed: postgres unreachable');
      res.status(503).json({ status: 'unavailable', postgres: 'fail' });
    }
  });

  return router;
}
