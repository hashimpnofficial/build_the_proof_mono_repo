import type { Logger } from 'pino';
import type { Actor } from '@/types/actor.js';

declare global {
  namespace Express {
    interface Request {
      log: Logger;
      auth: Actor | null;
    }
  }
}

export {};
