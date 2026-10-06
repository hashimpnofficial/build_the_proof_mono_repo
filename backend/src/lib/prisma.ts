import { logger } from '@/lib/logger.js';
import { PrismaClient } from '@prisma/client';

if (process.env.NODE_ENV === 'test') {
  let url: URL;
  try { url = new URL(process.env.DATABASE_URL ?? ''); }
  catch { throw new Error('DATABASE_URL must be a valid disposable test database URL'); }
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('Tests may only connect to disposable databases on loopback');
  }
}

export const prisma = new PrismaClient({
  ...(process.env.NODE_ENV === 'test' ? {datasources: {db: {url: process.env.DATABASE_URL!}}} : {}),
  // Allow brief connection contention without failing session rotation after
  // Prisma's two-second default. Transaction execution remains bounded at 5s;
  // individual long-running jobs opt into their own execution timeout.
  log: [{emit: 'event', level: 'query'}],
  transactionOptions: { maxWait: 10_000, timeout: 5_000 },
});

prisma.$on('query', event => {
  if (event.duration >= 200) logger.warn({durationMs: event.duration, target: event.target}, 'slow database query');
});
