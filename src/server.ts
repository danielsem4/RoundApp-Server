import { createApp } from './app.js';
import { EnvValidationError, parseEnv, type Env } from './config/env.js';
import { createLogger } from './config/logger.js';
import { createPrismaClient } from './database/prisma.js';
import { createShutdown } from './shutdown.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function loadEnv(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    if (error instanceof EnvValidationError) {
      // The logger is configured from the environment, so it does not exist yet.
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
const prisma = createPrismaClient({
  url: env.DATABASE_URL,
  poolMax: env.DATABASE_POOL_MAX,
  connectionTimeoutMs: env.DATABASE_CONNECTION_TIMEOUT_MS,
});
const app = createApp({
  prisma,
  logger,
  corsOrigins: env.CORS_ORIGINS,
  swaggerEnabled: env.SWAGGER_ENABLED,
});

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'server listening');
});

server.on('error', (error) => {
  logger.fatal({ err: error }, 'failed to start server');
  process.exit(1);
});

const shutdown = createShutdown({ server, prisma, logger, timeoutMs: SHUTDOWN_TIMEOUT_MS });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void shutdown(signal).then((exitCode) => process.exit(exitCode));
  });
}
