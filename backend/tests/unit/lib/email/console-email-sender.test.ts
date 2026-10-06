import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from '@/lib/logger.js';
import { createConsoleEmailSender } from '@/lib/email/console-email-sender.js';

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

describe('createConsoleEmailSender', () => {
  it('logs the reset token and recipient for local/dev visibility (no real delivery)', async () => {
    const { stream, lines } = captureStream();
    const sender = createConsoleEmailSender(createLogger({}, stream));
    const expiresAt = new Date('2026-08-07T11:00:00.000Z');

    await sender.sendPasswordReset({ to: 'aisha@example.com', resetToken: 'rT8kL2mN5pQ9wX3yZ6aB1cD4eF7gH0jK', expiresAt });

    const [entry] = lines();
    expect(entry.to).toBe('aisha@example.com');
    expect(entry.resetToken).toBe('rT8kL2mN5pQ9wX3yZ6aB1cD4eF7gH0jK');
  });

  it('resolves without throwing', async () => {
    const sender = createConsoleEmailSender(createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } })));
    await expect(
      sender.sendPasswordReset({ to: 'a@b.com', resetToken: 'x', expiresAt: new Date() }),
    ).resolves.toBeUndefined();
  });
});
