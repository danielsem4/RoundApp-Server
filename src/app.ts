import cors from 'cors';
import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';

import { createErrorHandler } from './middleware/error-handler.js';
import { notFound } from './middleware/not-found.js';
import { createRequestContext } from './middleware/request-context.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import type { HealthDatabaseClient } from './modules/health/health.service.js';
import { createDocsRouter } from './openapi/docs.routes.js';

const JSON_BODY_LIMIT = '100kb';

export interface AppDependencies {
  prisma: HealthDatabaseClient;
  logger: Logger;
  // Origins allowed to call the API from a browser. Empty allows none.
  corsOrigins: string[];
  swaggerEnabled: boolean;
}

export function createApp({
  prisma,
  logger,
  corsOrigins,
  swaggerEnabled,
}: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(createRequestContext(logger));
  app.use(helmet());
  app.use(cors({ origin: corsOrigins }));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use('/health', createHealthRouter(prisma));

  if (swaggerEnabled) {
    app.use('/docs', createDocsRouter());
  }

  // Business modules mount their routers here.
  const apiV1 = Router();
  app.use('/api/v1', apiV1);

  app.use(notFound);
  app.use(createErrorHandler(logger));

  return app;
}
