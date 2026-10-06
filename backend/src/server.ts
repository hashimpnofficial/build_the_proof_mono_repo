import cors from 'cors';
import cookieParser from 'cookie-parser';
import express, { type Express, type Router } from 'express';
import 'express-async-errors';
import helmet from 'helmet';
import type { Logger } from 'pino';
import type { CompanyRole } from '@prisma/client';
import type { Env } from '@/config/env.js';
import { createHealthRouter, type CheckDb } from '@/health/health.routes.js';
import { createAuthenticate } from '@/middleware/authenticate.js';
import { errorHandler } from '@/middleware/error-handler.js';
import { createGlobalRateLimiter } from '@/middleware/rate-limit.js';
import { requestContext } from '@/middleware/request-context.js';
import { routes as defaultRoutes } from '@/routes.js';

export interface CreateServerDeps {
  env: Env;
  logger: Logger;
  checkDb: CheckDb;
  getTokenVersion?: (userId: string) => Promise<number | null>;
  getMemberships?: (userId: string) => Promise<Array<{ companyId: string; role: CompanyRole }>>;
  routes?: Router;
  /** Mounted at the app root, alongside /health — e.g. the local storage driver's emulator routes. */
  rootRoutes?: Router;
}

export function createServer({
  env,
  logger,
  checkDb,
  getTokenVersion = () => Promise.resolve(null),
  getMemberships = () => Promise.resolve([]),
  routes: apiRoutes = defaultRoutes,
  rootRoutes,
}: CreateServerDeps): Express {
  const app = express();

  app.use(requestContext(logger));
  app.use(helmet());
  app.use(cookieParser());
  app.use(
    cors({
      credentials: true,
      origin(origin, callback) {
        if (!origin || env.CORS_ORIGINS.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
      },
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(createGlobalRateLimiter({ windowMs: env.RATE_LIMIT_WINDOW_MS, limit: env.RATE_LIMIT_MAX }));
  app.use(createAuthenticate({ jwtAccessSecret: env.JWT_ACCESS_SECRET, getTokenVersion, getMemberships }));

  app.use(createHealthRouter(checkDb));
  if (rootRoutes) {
    app.use(rootRoutes);
  }
  app.use('/api/v1', apiRoutes);

  // Sentry's Express error handler must come BEFORE the custom error handler
  // so Sentry captures the full request context. It is a no-op when Sentry
  // is not initialised (no SENTRY_DSN configured) because setupExpressErrorHandler
  // checks whether Sentry is initialised internally.
  // Import is deferred to avoid loading @sentry/node at module level in tests
  // where Sentry is never initialised.
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { setupExpressErrorHandler } = require('@sentry/node') as { setupExpressErrorHandler: (app: Express) => void };
    setupExpressErrorHandler(app);
  } catch {
    // @sentry/node not available or not initialised — safe to skip.
  }

  app.use(errorHandler);

  return app;
}
