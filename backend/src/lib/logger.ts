import type { Writable } from 'node:stream';
import pino from 'pino';

export interface CreateLoggerOptions {
  level?: string;
}

const REDACT_PATHS = ['password', 'token', 'authorization', 'refreshToken', 'secret'];
const REDACT_KEYS = ['password', 'token', 'authorization', 'refreshToken', 'secret', 'apiKey', 'api_key', 'apiSecret', 'api_secret', 'clientSecret'];

function wildcardPaths(): string[] {
  const paths = [...REDACT_PATHS];
  for (const key of REDACT_KEYS) {
    paths.push(`*.${key}`);
    paths.push(`*.*.${key}`);
    paths.push(`*.*.*.${key}`);
  }
  return paths;
}

export function createLogger(options: CreateLoggerOptions = {}, destination?: Writable): pino.Logger {
  const pinoOptions: pino.LoggerOptions = {
    level: options.level ?? 'info',
    redact: {
      paths: wildcardPaths(),
      censor: '[REDACTED]',
    },
  };

  return destination ? pino(pinoOptions, destination) : pino(pinoOptions);
}

export const logger = createLogger({level: process.env.LOG_LEVEL ?? 'info'});
