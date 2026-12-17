import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { createApp, type AppDependencies } from './app.js';
import { createLogCapture } from './test-support.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function createTestApp(
  queryRaw: () => Promise<unknown>,
  overrides: Partial<Omit<AppDependencies, 'prisma'>> = {},
) {
  const prisma = { $queryRaw: vi.fn(queryRaw) } as unknown as AppDependencies['prisma'];
  const { logger, lines } = createLogCapture();
  const app = createApp({ prisma, logger, corsOrigins: [], swaggerEnabled: true, ...overrides });
  return { app, lines };
}

const databaseUp = () => Promise.resolve([{ '?column?': 1 }]);
const databaseDown = () => Promise.reject(new Error('connection refused'));

describe('GET /health/live', () => {
  it('returns 200 without touching the database', async () => {
    const response = await request(createTestApp(databaseDown).app).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});

describe('GET /health/ready', () => {
  it('returns 200 when the database responds', async () => {
    const response = await request(createTestApp(databaseUp).app).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('returns 503 when the database is unreachable', async () => {
    const response = await request(createTestApp(databaseDown).app).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'unavailable', database: 'down' });
  });

  it('recovers as soon as the database responds again', async () => {
    let available = false;
    const { app } = createTestApp(() => (available ? databaseUp() : databaseDown()));

    expect((await request(app).get('/health/ready')).status).toBe(503);
    available = true;
    expect((await request(app).get('/health/ready')).status).toBe(200);
    available = false;
    expect((await request(app).get('/health/ready')).status).toBe(503);
  });
});

describe('error responses', () => {
  it('returns the error envelope for an unknown route', async () => {
    const response = await request(createTestApp(databaseUp).app).get('/nope');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /nope not found',
        requestId: response.headers['x-request-id'],
      },
    });
  });

  it('returns a JSON 404 under the reserved /api/v1 prefix', async () => {
    const response = await request(createTestApp(databaseUp).app).get('/api/v1/anything');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('returns 400 MALFORMED_JSON for a malformed JSON body', async () => {
    const response = await request(createTestApp(databaseUp).app)
      .post('/api/v1/anything')
      .set('Content-Type', 'application/json')
      .send('{"password": "hunter2", bad');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'MALFORMED_JSON',
        message: 'Request body is not valid JSON',
        requestId: response.headers['x-request-id'],
      },
    });
    expect(response.text).not.toContain('hunter2');
  });

  it('returns 413 PAYLOAD_TOO_LARGE for a body over the size limit', async () => {
    const response = await request(createTestApp(databaseUp).app)
      .post('/api/v1/anything')
      .send({ blob: 'x'.repeat(200 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body).toMatchObject({ error: { code: 'PAYLOAD_TOO_LARGE' } });
  });
});

describe('request IDs', () => {
  it('generates an ID and returns it in the X-Request-Id header', async () => {
    const response = await request(createTestApp(databaseUp).app).get('/health/live');

    expect(response.headers['x-request-id']).toMatch(UUID);
  });

  it('reuses a well-formed inbound X-Request-Id', async () => {
    const response = await request(createTestApp(databaseUp).app)
      .get('/nope')
      .set('X-Request-Id', 'client-abc.123');

    expect(response.headers['x-request-id']).toBe('client-abc.123');
    expect(response.body).toMatchObject({ error: { requestId: 'client-abc.123' } });
  });

  it('replaces an inbound X-Request-Id that is not safe to echo', async () => {
    const response = await request(createTestApp(databaseUp).app)
      .get('/health/live')
      .set('X-Request-Id', 'x'.repeat(65));

    expect(response.headers['x-request-id']).toMatch(UUID);
  });
});

describe('request logging', () => {
  it('writes one line with the request ID, method, path, status and duration', async () => {
    const { app, lines } = createTestApp(databaseUp);

    const response = await request(app).get('/health/live');

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      requestId: response.headers['x-request-id'],
      method: 'GET',
      path: '/health/live',
      status: 200,
    });
    expect(lines[0]?.durationMs).toBeTypeOf('number');
  });

  it('does not log bodies, query strings or credentials', async () => {
    const { app, lines } = createTestApp(databaseUp);

    await request(app)
      .post('/api/v1/login?token=query-secret')
      .set('Authorization', 'Bearer header-secret')
      .set('Cookie', 'session=cookie-secret')
      .send({ password: 'body-secret' });

    const logged = JSON.stringify(lines);
    expect(lines[0]).toMatchObject({ path: '/api/v1/login', status: 404 });
    expect(logged).not.toMatch(/query-secret|header-secret|cookie-secret|body-secret/);
  });
});

describe('security middleware', () => {
  it('sets security headers and hides x-powered-by', async () => {
    const response = await request(createTestApp(databaseUp).app).get('/health/live');

    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toBeDefined();
    expect(response.headers['strict-transport-security']).toBeDefined();
  });

  it('allows a configured CORS origin', async () => {
    const { app } = createTestApp(databaseUp, { corsOrigins: ['https://app.example.com'] });

    const response = await request(app)
      .get('/health/live')
      .set('Origin', 'https://app.example.com');

    expect(response.headers['access-control-allow-origin']).toBe('https://app.example.com');
  });

  it('does not allow an origin that is not configured', async () => {
    const { app } = createTestApp(databaseUp, { corsOrigins: ['https://app.example.com'] });

    const response = await request(app).get('/health/live').set('Origin', 'https://evil.example');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows no cross-origin access by default', async () => {
    const response = await request(createTestApp(databaseUp).app)
      .get('/health/live')
      .set('Origin', 'https://app.example.com');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('API documentation', () => {
  it('serves an OpenAPI document that lists only the implemented endpoints', async () => {
    const response = await request(createTestApp(databaseUp).app).get('/docs/openapi.json');
    const document = response.body as {
      openapi: string;
      paths: Record<string, unknown>;
      components: { schemas: Record<string, unknown> };
    };

    expect(response.status).toBe(200);
    expect(document.openapi).toBe('3.1.0');
    expect(Object.keys(document.paths).sort()).toEqual(['/health/live', '/health/ready']);
    expect(document.components.schemas).toHaveProperty('ErrorResponse');
  });

  it('serves Swagger UI', async () => {
    const response = await request(createTestApp(databaseUp).app).get('/docs/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('swagger-ui');
  });

  it('serves neither when Swagger is disabled', async () => {
    const { app } = createTestApp(databaseUp, { swaggerEnabled: false });

    expect((await request(app).get('/docs/')).status).toBe(404);
    expect((await request(app).get('/docs/openapi.json')).status).toBe(404);
  });
});
