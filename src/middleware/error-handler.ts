import { STATUS_CODES } from 'node:http';

import type { ErrorRequestHandler } from 'express';
import type { Logger } from 'pino';

import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import type { ErrorResponse } from '../errors/error-response.js';

// Errors raised by Express middleware (e.g. the JSON body parser) carry a 4xx
// status and `expose: true` when they are the client's fault.
function fromHttpError(err: unknown): AppError | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  if (!('expose' in err) || err.expose !== true) return undefined;
  if (!('status' in err) || typeof err.status !== 'number') return undefined;
  if (err.status < 400 || err.status >= 500) return undefined;

  const type = 'type' in err ? err.type : undefined;
  if (type === 'entity.parse.failed') {
    return new AppError(400, ErrorCode.MALFORMED_JSON, 'Request body is not valid JSON');
  }
  if (type === 'entity.too.large') {
    return new AppError(413, ErrorCode.PAYLOAD_TOO_LARGE, 'Request body is too large');
  }
  return new AppError(err.status, ErrorCode.BAD_REQUEST, STATUS_CODES[err.status] ?? 'Bad request');
}

// The only place that turns an error into a response. Anything that is not an
// AppError is logged in full and answered with a fixed message, so internal
// details never reach the client.
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  // Express identifies error handlers by their four-argument signature.
  return (err: unknown, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }

    const { requestId } = res.locals;
    const appError = err instanceof AppError ? err : fromHttpError(err);

    if (appError === undefined || appError.status >= 500) {
      logger.error({ err, requestId }, 'request failed');
    }

    if (appError === undefined) {
      const body: ErrorResponse = {
        error: {
          code: ErrorCode.INTERNAL_SERVER_ERROR,
          message: 'Internal server error',
          requestId,
        },
      };
      res.status(500).json(body);
      return;
    }

    const body: ErrorResponse = {
      error: {
        code: appError.code,
        message: appError.message,
        requestId,
        ...(appError.details !== undefined && { details: appError.details }),
      },
    };
    res.status(appError.status).json(body);
  };
}
