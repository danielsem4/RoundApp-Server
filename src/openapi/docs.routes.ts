import { Router } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';

import { createOpenApiDocument } from './openapi.js';

export function createDocsRouter(): Router {
  const document = createOpenApiDocument();
  const router = Router();

  router.get('/openapi.json', (_req, res) => {
    res.json(document);
  });

  // The default policy upgrades every request to HTTPS, which stops some
  // browsers loading the UI's assets from a plain-HTTP local server.
  router.use(
    helmet.contentSecurityPolicy({ directives: { upgradeInsecureRequests: null } }),
    swaggerUi.serve,
    swaggerUi.setup(document),
  );

  return router;
}
