import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { createApp, type AppDependencies } from './app.js';

function createTestApp(queryRaw: () => Promise<unknown>) {
  const prisma = { $queryRaw: vi.fn(queryRaw) } as unknown as AppDependencies['prisma'];
  return createApp({ prisma });
}

const databaseUp = () => Promise.resolve([{ '?column?': 1 }]);
const databaseDown = () => Promise.reject(new Error('connection refused'));

describe('GET /health/live', () => {
  it('returns 200 without touching the database', async () => {
    const response = await request(createTestApp(databaseDown)).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});

describe('GET /health/ready', () => {
  it('returns 200 when the database responds', async () => {
    const response = await request(createTestApp(databaseUp)).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('returns 503 when the database is unreachable', async () => {
    const response = await request(createTestApp(databaseDown)).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'unavailable', database: 'down' });
  });
});

describe('unknown routes', () => {
  it('returns a JSON 404', async () => {
    const response = await request(createTestApp(databaseUp)).get('/nope');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /nope not found' },
    });
  });

  it('returns a JSON 404 under the reserved /api/v1 prefix', async () => {
    const response = await request(createTestApp(databaseUp)).get('/api/v1/anything');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('returns a JSON 400 for a malformed JSON body', async () => {
    const response = await request(createTestApp(databaseUp))
      .post('/api/v1/anything')
      .set('Content-Type', 'application/json')
      .send('{bad');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { code: 'BAD_REQUEST', message: 'Bad Request' } });
  });

  it('does not expose the x-powered-by header', async () => {
    const response = await request(createTestApp(databaseUp)).get('/health/live');

    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
