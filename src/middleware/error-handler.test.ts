import express, { type Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import { errorResponseSchema } from '../errors/error-response.js';
import { createLogCapture, type LogLine } from '../test-support.js';
import { createErrorHandler } from './error-handler.js';
import { createRequestContext } from './request-context.js';

const SECRET_URL = 'postgresql://admin:s3cret@db.internal:5432/roundapp';

function createTestApp(thrown: unknown): { app: Express; lines: LogLine[] } {
  const { logger, lines } = createLogCapture();
  const app = express();
  app.use(createRequestContext(logger));
  app.get('/sync', () => {
    throw thrown;
  });
  app.get('/async', async () => {
    await Promise.resolve();
    throw thrown;
  });
  app.use(createErrorHandler(logger));
  return { app, lines };
}

describe('error handler', () => {
  it('sends the status, code, message and details of an AppError', async () => {
    const details = [{ field: 'name' }];
    const { app, lines } = createTestApp(
      new AppError(400, ErrorCode.VALIDATION_ERROR, 'Nope', details),
    );

    const response = await request(app).get('/sync');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Nope',
        requestId: response.headers['x-request-id'],
        details,
      },
    });
    expect(lines.filter((line) => line.msg === 'request failed')).toHaveLength(0);
  });

  it('omits details when the error has none', async () => {
    const { app } = createTestApp(new AppError(404, ErrorCode.NOT_FOUND, 'Gone'));

    const response = await request(app).get('/sync');

    expect(response.body).not.toHaveProperty('error.details');
  });

  it('handles errors thrown from async handlers', async () => {
    const { app } = createTestApp(new AppError(404, ErrorCode.NOT_FOUND, 'Gone'));

    const response = await request(app).get('/async');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('hides everything about an unexpected error from the client', async () => {
    const { app } = createTestApp(new Error(`connect failed for ${SECRET_URL}`));

    const response = await request(app).get('/async');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
        requestId: response.headers['x-request-id'],
      },
    });
    expect(response.text).not.toMatch(/s3cret|db\.internal|connect failed|\.ts|at /);
  });

  it('logs an unexpected error once, with its stack and the request ID', async () => {
    const { app, lines } = createTestApp(new Error('boom'));

    const response = await request(app).get('/sync');

    const failures = lines.filter((line) => line.msg === 'request failed');
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      level: 50,
      requestId: response.headers['x-request-id'],
      err: { message: 'boom' },
    });
    expect((failures[0]?.err as { stack: string }).stack).toContain('error-handler.test.ts');
  });

  it('answers a thrown non-Error value with a generic 500', async () => {
    const { app } = createTestApp('just a string with s3cret');

    const response = await request(app).get('/sync');

    expect(response.status).toBe(500);
    expect(response.text).not.toContain('s3cret');
  });

  it('does not trust a status carried by an error that is not marked exposable', async () => {
    const { app } = createTestApp(Object.assign(new Error('s3cret'), { status: 400 }));

    const response = await request(app).get('/sync');

    expect(response.status).toBe(500);
    expect(response.text).not.toContain('s3cret');
  });

  it('always produces a body that matches the documented error schema', async () => {
    for (const thrown of [new Error('boom'), new AppError(404, ErrorCode.NOT_FOUND, 'Gone')]) {
      const response = await request(createTestApp(thrown).app).get('/sync');

      expect(errorResponseSchema.safeParse(response.body).success).toBe(true);
    }
  });
});
