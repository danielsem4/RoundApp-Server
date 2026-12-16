import express, { Router, type Express } from 'express';

import { errorHandler } from './middleware/error-handler.js';
import { notFound } from './middleware/not-found.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import type { HealthDatabaseClient } from './modules/health/health.service.js';

export interface AppDependencies {
  prisma: HealthDatabaseClient;
}

export function createApp({ prisma }: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());

  app.use('/health', createHealthRouter(prisma));

  // Business modules mount their routers here.
  const apiV1 = Router();
  app.use('/api/v1', apiV1);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
