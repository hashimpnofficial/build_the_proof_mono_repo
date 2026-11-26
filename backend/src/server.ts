import * as Sentry from '@sentry/node';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import express, { type Express, type Router } from 'express';
import 'express-async-errors';
import helmet from 'helmet';
import type { Logger } from 'pino';
import type { CompanyRole } from '@prisma/client';
import type { Env } from '@/config/env.js';
import { NotFoundError } from '@/lib/errors.js';
import { createHealthRouter, type CheckDb } from '@/health/health.routes.js';
import { createAuthenticate } from '@/middleware/authenticate.js';
import { errorHandler } from '@/middleware/error-handler.js';
import { createGlobalRateLimiter } from '@/middleware/rate-limit.js';
import { requestContext } from '@/middleware/request-context.js';
import type { AuthState } from '@/modules/auth/session.repository.js';
import { routes as defaultRoutes } from '@/routes.js';

export interface CreateServerDeps {
  env: Env;
  logger: Logger;
  checkDb: CheckDb;
  getTokenVersion?: (userId: string) => Promise<number | null>;
  getMemberships?: (userId: string) => Promise<Array<{ companyId: string; role: CompanyRole }>>;
  getAuthState?: (userId: string, sessionId: string | undefined) => Promise<AuthState | null>;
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
  getAuthState,
  routes: apiRoutes = defaultRoutes,
  rootRoutes,
}: CreateServerDeps): Express {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(requestContext(logger));
  app.use(helmet());
  app.use(cookieParser());
  app.use(
    cors({
      credentials: true,
      // Every authenticated call sends an Authorization header, so it needs a preflight. Without
      // this, Chrome re-asks after 5 s, adding a full round trip to Sydney to most API calls.
      maxAge: 600,
      origin(origin, callback) {
        // An unlisted origin is simply not granted CORS headers; the browser blocks it.
        // Passing an Error here would surface as a 500 and a Sentry event for every probe.
        callback(null, !origin || env.CORS_ORIGINS.includes(origin));
      },
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(createHealthRouter(checkDb));
  app.use(createGlobalRateLimiter({ windowMs: env.RATE_LIMIT_WINDOW_MS, limit: env.RATE_LIMIT_MAX }));
  app.use(createAuthenticate({ jwtAccessSecret: env.JWT_ACCESS_SECRET, getTokenVersion, getMemberships, ...(getAuthState ? {getAuthState} : {}) }));

  if (rootRoutes) {
    app.use(rootRoutes);
  }
  app.use('/api/v1', apiRoutes);
  // Anything not matched above gets the same JSON error shape as every other failure.
  app.use((_req, _res, next) => next(new NotFoundError('NOT_FOUND')));

  // Sentry's Express error handler must come BEFORE the custom error handler
  // so Sentry captures the full request context. It is a no-op when Sentry
  // is not initialised (no SENTRY_DSN configured) because setupExpressErrorHandler
  // checks whether Sentry is initialised internally.
  // Import is deferred to avoid loading @sentry/node at module level in tests
  // where Sentry is never initialised.
  if (Sentry.isInitialized()) Sentry.setupExpressErrorHandler(app);

  app.use(errorHandler);

  return app;
}
