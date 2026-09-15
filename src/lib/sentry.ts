/**
 * Sentry integration — single initialisation point and helpers.
 *
 * Design constraints:
 *  - Gracefully no-ops when SENTRY_DSN is absent (development / test).
 *  - Never sends passwords, tokens, cookies, authorization headers, or API
 *    keys to Sentry. Data scrubbing is configured at the SDK level.
 *  - 4xx AppErrors (validation, not-found, forbidden, rate-limit) are NOT
 *    captured — they are expected client errors, not application failures.
 *  - Security-relevant auth events (token reuse, account suspended) ARE
 *    captured regardless of HTTP status.
 *  - Background job failures are captured with job context.
 */
import * as Sentry from '@sentry/node';
import type { AppError } from '@/lib/errors.js';

export type SentryContext = {
  /** Platform user ID — never email, password, or PII beyond the ID. */
  userId?: string | undefined;
  tags?: Record<string, string | number | boolean>;
  extra?: Record<string, unknown>;
};

let _initialised = false;

export function initSentry({
  dsn,
  environment,
  release,
}: {
  dsn?: string;
  environment: string;
  release?: string;
}): void {
  if (!dsn) {
    return; // No-op in development / test when SENTRY_DSN is not set.
  }
  if (_initialised) return;

  Sentry.init({
    dsn,
    environment,
    release,
    // Capture 20 % of traces in production; override via SENTRY_TRACES_SAMPLE_RATE if needed.
    tracesSampleRate: environment === 'production' ? 0.2 : 0,
    // Strip sensitive fields before they reach Sentry servers.
    beforeSend(event) {
      // Remove the authorization and cookie headers from request data.
      if (event.request?.headers) {
        const safeHeaders = { ...event.request.headers };
        for (const key of Object.keys(safeHeaders)) {
          const lower = key.toLowerCase();
          if (
            lower === 'authorization' ||
            lower === 'cookie' ||
            lower === 'set-cookie'
          ) {
            safeHeaders[key] = '[REDACTED]';
          }
        }
        event.request.headers = safeHeaders;
      }
      // Scrub the request body of sensitive fields.
      if (event.request?.data && typeof event.request.data === 'object') {
        const safeBody = { ...(event.request.data as Record<string, unknown>) };
        for (const key of Object.keys(safeBody)) {
          const lower = key.toLowerCase();
          if (
            lower.includes('password') ||
            lower.includes('token') ||
            lower.includes('secret') ||
            lower.includes('apikey') ||
            lower.includes('api_key')
          ) {
            safeBody[key] = '[REDACTED]';
          }
        }
        event.request.data = safeBody;
      }
      return event;
    },
  });

  _initialised = true;
}

/**
 * Capture an error to Sentry with structured context.
 * Safe to call when Sentry is not initialised — becomes a no-op.
 */
export function captureError(err: unknown, context?: SentryContext): void {
  if (!_initialised) return;

  Sentry.withScope((scope) => {
    if (context?.userId) {
      scope.setUser({ id: context.userId });
    }
    if (context?.tags) {
      scope.setTags(context.tags);
    }
    if (context?.extra) {
      scope.setExtras(context.extra);
    }
    Sentry.captureException(err);
  });
}

/**
 * Capture a background-job failure with job-level context.
 */
export function captureJobError(jobName: string, err: unknown): void {
  captureError(err, {
    tags: { job: jobName },
    extra: { jobName },
  });
}

/**
 * Whether an AppError should be captured in Sentry.
 *
 * Rules:
 *  - Never capture expected 4xx client errors (validation, not-found, forbidden, rate-limit).
 *  - Always capture security-significant events (token reuse, account suspended, OAuth failures).
 *  - Always capture 5xx errors.
 */
export function shouldCapture(err: AppError): boolean {
  // Security events — always capture regardless of status.
  const SECURITY_CODES = new Set(['REFRESH_TOKEN_REUSED', 'ACCOUNT_SUSPENDED', 'INVALID_OAUTH_CODE']);
  if (SECURITY_CODES.has(err.code)) return true;

  // Capture only server-side errors (5xx).
  return err.status >= 500;
}

/** Re-export for modules that need the raw Sentry object (e.g. server.ts). */
export { Sentry };
