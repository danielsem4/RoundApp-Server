import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

import {
  livenessResponseSchema,
  notReadyResponseSchema,
  readyResponseSchema,
} from './health.schemas.js';

export function registerHealthPaths(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/health/live',
    tags: ['Health'],
    summary: 'Liveness probe',
    description: 'Reports that the process is running. Does not touch the database.',
    responses: {
      200: {
        description: 'The process is up',
        content: { 'application/json': { schema: livenessResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/health/ready',
    tags: ['Health'],
    summary: 'Readiness probe',
    description: 'Reports whether the service can reach its database.',
    responses: {
      200: {
        description: 'The database is reachable',
        content: { 'application/json': { schema: readyResponseSchema } },
      },
      503: {
        description: 'The database is unreachable',
        content: { 'application/json': { schema: notReadyResponseSchema } },
      },
    },
  });
}
