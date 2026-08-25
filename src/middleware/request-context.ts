import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Logger } from 'pino';

interface RequestContextStore {
  requestId: string;
}

const requestContextStorage = new AsyncLocalStorage<RequestContextStore>();

export function getRequestId(): string | undefined {
  return requestContextStorage.getStore()?.requestId;
}

export function requestContext(baseLogger: Logger): RequestHandler {
  return function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
    const requestId = randomUUID();
    req.log = baseLogger.child({ requestId });
    res.setHeader('X-Request-Id', requestId);
    requestContextStorage.run({ requestId }, next);
  };
}
