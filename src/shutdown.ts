import type { Server } from 'node:http';

import type { Logger } from 'pino';

import type { PrismaClient } from './generated/prisma/client.js';

export interface ShutdownOptions {
  server: Server;
  prisma: Pick<PrismaClient, '$disconnect'>;
  logger: Logger;
  // How long in-flight requests get to finish before their connections are closed.
  timeoutMs: number;
}

// Returns a function that stops the HTTP server, then disconnects the
// database, and resolves with the process exit code. Repeated calls (a second
// signal) join the shutdown already in progress.
export function createShutdown({
  server,
  prisma,
  logger,
  timeoutMs,
}: ShutdownOptions): (signal: string) => Promise<number> {
  let pending: Promise<number> | undefined;

  async function run(signal: string): Promise<number> {
    logger.info({ signal }, 'shutting down');
    let exitCode = 0;

    const forceClose = setTimeout(() => {
      logger.warn('shutdown timeout reached, closing open connections');
      exitCode = 1;
      server.closeAllConnections();
    }, timeoutMs);
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
    clearTimeout(forceClose);

    try {
      await prisma.$disconnect();
    } catch (error) {
      logger.error({ err: error }, 'failed to disconnect from the database');
      exitCode = 1;
    }
    return exitCode;
  }

  return (signal) => {
    pending ??= run(signal);
    return pending;
  };
}
