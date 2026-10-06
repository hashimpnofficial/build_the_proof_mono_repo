import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Logger } from 'pino';

interface RequestContextStore {
  requestId: string;
  cache: Map<object, unknown>;
}

const requestContextStorage = new AsyncLocalStorage<RequestContextStore>();

export function getRequestId(): string | undefined {
  return requestContextStorage.getStore()?.requestId;
}

export function requestCache<T>(key: object, create: () => T): T | undefined {
  const context = requestContextStorage.getStore();
  if (!context) return undefined;
  if (!context.cache.has(key)) context.cache.set(key, create());
  return context.cache.get(key) as T;
}

export function requestContext(baseLogger: Logger): RequestHandler {
  return function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
    const requestId = randomUUID();
    req.log = baseLogger.child({ requestId });
    res.setHeader('X-Request-Id', requestId);
    const start = performance.now();
    res.on('finish', () => req.log.info({method: req.method, route: req.route?.path ?? 'unmatched', status: res.statusCode, durationMs: Math.round(performance.now() - start)}, 'http request'));
    requestContextStorage.run({ requestId, cache: new Map() }, next);
  };
}
