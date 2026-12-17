import express, { type Express, type RequestHandler } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { createLogCapture } from '../test-support.js';
import { createErrorHandler } from './error-handler.js';
import { createRequestContext } from './request-context.js';
import { validate } from './validate.js';

const paramsSchema = z.object({ id: z.coerce.number().int().positive() });
const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  search: z.string().optional(),
});
const bodySchema = z.strictObject({
  name: z.string().trim().min(1),
  tags: z.array(z.string()).default([]),
});

// The handler's types come from the schemas; nothing is declared twice.
const echo: RequestHandler<
  z.infer<typeof paramsSchema>,
  unknown,
  z.infer<typeof bodySchema>,
  z.infer<typeof querySchema>
> = (req, res) => {
  const id: number = req.params.id;
  const page: number = req.query.page;
  const name: string = req.body.name;
  res.json({ data: { id, page, name, tags: req.body.tags, search: req.query.search } });
};

function createTestApp(): Express {
  const { logger } = createLogCapture();
  const app = express();
  app.use(createRequestContext(logger));
  app.use(express.json());
  app.put(
    '/items/:id',
    validate({ params: paramsSchema, query: querySchema, body: bodySchema }),
    echo,
  );
  app.get('/items', validate({ query: querySchema }), (req, res) => {
    res.json({ data: req.query });
  });
  app.use(createErrorHandler(logger));
  return app;
}

describe('validate', () => {
  it('passes parsed, coerced and defaulted values to the handler', async () => {
    const response = await request(createTestApp())
      .put('/items/42?search=abc')
      .send({ name: '  Ward round  ' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: { id: 42, page: 1, name: 'Ward round', tags: [], search: 'abc' },
    });
  });

  it('replaces req.query, which Express 5 exposes as a read-only getter', async () => {
    const response = await request(createTestApp()).get('/items?page=3&unknown=1');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { page: 3 } });
  });

  it('rejects an invalid body', async () => {
    const response = await request(createTestApp()).put('/items/1').send({ name: '' });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed' },
    });
    expect(response.body).toHaveProperty('error.details', [
      expect.objectContaining({ location: 'body', path: 'name' }),
    ]);
  });

  it('rejects a missing body', async () => {
    const response = await request(createTestApp()).put('/items/1');

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error.details.0.location', 'body');
  });

  it('rejects unknown body fields when the schema is strict', async () => {
    const response = await request(createTestApp())
      .put('/items/1')
      .send({ name: 'a', role: 'admin' });

    expect(response.status).toBe(400);
  });

  it('rejects invalid query parameters', async () => {
    const response = await request(createTestApp()).get('/items?page=0');

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error.details', [
      expect.objectContaining({ location: 'query', path: 'page' }),
    ]);
  });

  it('rejects invalid route parameters', async () => {
    const response = await request(createTestApp()).put('/items/abc').send({ name: 'a' });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error.details', [
      expect.objectContaining({ location: 'params', path: 'id' }),
    ]);
  });

  it('reports the issues from every location in one response', async () => {
    const response = await request(createTestApp()).put('/items/abc?page=0').send({});
    const { details } = (response.body as { error: { details: { location: string }[] } }).error;

    expect(details.map((issue) => issue.location)).toEqual(['params', 'query', 'body']);
  });

  it('does not echo the rejected values back', async () => {
    const response = await request(createTestApp())
      .put('/items/1')
      .send({ name: 'a', password: 'hunter2' });

    expect(response.status).toBe(400);
    expect(response.text).not.toContain('hunter2');
  });
});
