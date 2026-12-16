import { createApp } from './app.js';
import { EnvValidationError, parseEnv, type Env } from './config/env.js';
import { createPrismaClient } from './database/prisma.js';

function loadEnv(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

const env = loadEnv();
const prisma = createPrismaClient(env.DATABASE_URL);
const app = createApp({ prisma });

const server = app.listen(env.PORT, () => {
  console.log(`RoundApp Server listening on port ${String(env.PORT)} (${env.NODE_ENV})`);
});

server.on('error', (error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

function shutdown(signal: NodeJS.Signals): void {
  console.log(`${signal} received, shutting down`);
  server.close(() => {
    prisma
      .$disconnect()
      .catch((error: unknown) => {
        console.error('Error while disconnecting from the database:', error);
        process.exitCode = 1;
      })
      .finally(() => {
        process.exit();
      });
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
