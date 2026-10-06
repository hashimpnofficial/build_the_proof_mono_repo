import type { Server } from 'node:http';
import type { Logger } from 'pino';

export interface GracefulShutdownDeps {
  server: Server;
  prisma: { $disconnect: () => Promise<void> };
  logger: Logger;
  exit?: (code: number) => void;
}

export function createGracefulShutdown({
  server,
  prisma,
  logger,
  exit = process.exit.bind(process),
}: GracefulShutdownDeps): (signal: string) => void {
  let shuttingDown = false;

  return function shutdown(signal: string): void {
    if (shuttingDown) return;
    shuttingDown = true;

    logger.info({ signal }, 'shutdown signal received, draining connections');

    // Idle keep-alive sockets never end on their own; actively-processing sockets are left
    // alone so their in-flight request can finish. Without this, close() waits out the full
    // keep-alive timeout before its callback fires.
    server.closeIdleConnections();
    const idleSweep = setInterval(() => server.closeIdleConnections(), 50);

    server.close((closeErr) => {
      clearInterval(idleSweep);
      prisma
        .$disconnect()
        .catch((disconnectErr: unknown) => {
          logger.error({ err: disconnectErr }, 'error disconnecting prisma during shutdown');
        })
        .finally(() => {
          if (closeErr) {
            logger.error({ err: closeErr }, 'error while closing server');
            exit(1);
          } else {
            logger.info('shutdown complete');
            exit(0);
          }
        });
    });
  };
}
