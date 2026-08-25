import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from '@/lib/logger.js';

function captureStream() {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });
  return { stream, lines: () => chunks.join('').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) };
}

describe('createLogger', () => {
  it('emits JSON log lines', () => {
    const { stream, lines } = captureStream();
    const logger = createLogger({}, stream);
    logger.info('hello world');
    const [entry] = lines();
    expect(entry.msg).toBe('hello world');
  });

  it('defaults to info level', () => {
    const { stream, lines } = captureStream();
    const logger = createLogger({}, stream);
    logger.debug('should not appear');
    logger.info('should appear');
    const entries = lines();
    expect(entries).toHaveLength(1);
    expect(entries[0].msg).toBe('should appear');
  });

  it('honors an explicit level', () => {
    const { stream, lines } = captureStream();
    const logger = createLogger({ level: 'debug' }, stream);
    logger.debug('debug line');
    expect(lines()).toHaveLength(1);
  });

  for (const field of ['password', 'token', 'authorization', 'refreshToken', 'secret']) {
    it(`redacts top-level "${field}"`, () => {
      const { stream, lines } = captureStream();
      const logger = createLogger({}, stream);
      logger.info({ [field]: 'super-secret-value' }, 'logging with sensitive field');
      const raw = JSON.stringify(lines()[0]);
      expect(raw).not.toContain('super-secret-value');
    });
  }

  it('redacts nested sensitive fields (e.g. req.headers.authorization)', () => {
    const { stream, lines } = captureStream();
    const logger = createLogger({}, stream);
    logger.info({ req: { headers: { authorization: 'Bearer super-secret-token' } } }, 'request log');
    const raw = JSON.stringify(lines()[0]);
    expect(raw).not.toContain('super-secret-token');
  });

  it('does not redact unrelated fields', () => {
    const { stream, lines } = captureStream();
    const logger = createLogger({}, stream);
    logger.info({ requestId: 'abc-123', userId: 'user-1' }, 'ok');
    const [entry] = lines();
    expect(entry.requestId).toBe('abc-123');
    expect(entry.userId).toBe('user-1');
  });
});
