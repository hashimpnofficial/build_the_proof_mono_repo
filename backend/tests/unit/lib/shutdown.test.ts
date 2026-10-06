import http, { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Writable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '@/lib/logger.js';
import { createGracefulShutdown } from '@/lib/shutdown.js';

function silentLogger() {
  return createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }));
}

async function startServerWithDelayedHandler(delayMs: number): Promise<{ server: Server; port: number }> {
  const server = http.createServer((_req, res) => {
    setTimeout(() => {
      res.writeHead(200);
      res.end('ok');
    }, delayMs);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  return { server, port };
}

function get(port: number): Promise<{ status: number }> {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/', timeout: 3000 }, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode ?? 0 }));
    });
    req.on('error', reject);
  });
}

describe('createGracefulShutdown (AC-6)', () => {
  let server: Server | undefined;

  afterEach(() => {
    server?.close();
    server = undefined;
  });

  it('lets an in-flight request complete, refuses new connections, disconnects prisma, and exits 0', async () => {
    const started = await startServerWithDelayedHandler(80);
    server = started.server;
    const { port } = started;

    const disconnect = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();
    const shutdown = createGracefulShutdown({
      server,
      prisma: { $disconnect: disconnect },
      logger: silentLogger(),
      exit,
    });

    const inFlight = get(port);
    // Give the delayed handler a moment to be mid-flight before triggering shutdown.
    await new Promise((resolve) => setTimeout(resolve, 20));
    shutdown('SIGTERM');

    // New connections must be refused right away, before the in-flight request finishes.
    await expect(get(port)).rejects.toThrow();

    const res = await inFlight;
    expect(res.status).toBe(200);

    await vi.waitFor(() => {
      expect(disconnect).toHaveBeenCalledTimes(1);
      expect(exit).toHaveBeenCalledWith(0);
    });
  });

  it('is idempotent: a second call before shutdown completes does not close the server or exit twice', async () => {
    const started = await startServerWithDelayedHandler(20);
    server = started.server;

    const disconnect = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();
    const shutdown = createGracefulShutdown({
      server,
      prisma: { $disconnect: disconnect },
      logger: silentLogger(),
      exit,
    });

    shutdown('SIGTERM');
    shutdown('SIGINT');

    await vi.waitFor(() => {
      expect(exit).toHaveBeenCalledTimes(1);
    });
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
