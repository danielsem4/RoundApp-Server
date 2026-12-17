import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';

import { errorResponseSchema } from '../errors/error-response.js';
import { registerHealthPaths } from '../modules/health/health.openapi.js';

// Builds the OpenAPI document from the same Zod schemas the code validates
// with. Each module registers its paths from `<name>.openapi.ts`; add the call
// here when a module is added.
//
// A schema becomes a named, reusable component through `.meta({ id })`.
// `registry.register()` is not used: it depends on the library's
// `extendZodWithOpenApi` patch, which failed with Zod 4.6
// ("openapi is not a function").
export function createOpenApiDocument(): ReturnType<OpenApiGeneratorV31['generateDocument']> {
  const registry = new OpenAPIRegistry();

  registerHealthPaths(registry);

  const definitions = [
    ...registry.definitions,
    // Listed explicitly so the error envelope is documented before any
    // endpoint references it.
    { type: 'schema' as const, schema: errorResponseSchema },
  ];

  return new OpenApiGeneratorV31(definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'RoundApp Server API',
      version: '0.1.0',
      description: 'Backend for RoundApp, a clinical education platform.',
    },
  });
}
