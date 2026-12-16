import { Router } from 'express';

import { createHealthController } from './health.controller.js';
import { createHealthService, type HealthDatabaseClient } from './health.service.js';

export function createHealthRouter(db: HealthDatabaseClient): Router {
  const controller = createHealthController(createHealthService(db));
  const router = Router();

  router.get('/live', controller.live);
  router.get('/ready', controller.ready);

  return router;
}
