import { randomUUID } from 'node:crypto';

import type { RequestHandler } from 'express';
import type { Logger } from 'pino';

const REQUEST_ID_HEADER = 'X-Request-Id';
// An inbound ID is reused only if it is safe to echo into headers and logs.
const SAFE_REQUEST_ID = /^[\w.-]{1,64}$/;

// Assigns the request ID and writes one log line per completed request.
// Bodies, headers and query strings are deliberately never logged.
export function createRequestContext(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const inbound = req.get(REQUEST_ID_HEADER);
    const requestId =
      inbound !== undefined && SAFE_REQUEST_ID.test(inbound) ? inbound : randomUUID();
    const { method, path } = req;
    const startedAt = performance.now();

    res.locals.requestId = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);

    res.on('finish', () => {
      const status = res.statusCode;
      const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
      const durationMs = Math.round(performance.now() - startedAt);
      logger[level]({ requestId, method, path, status, durationMs }, 'request completed');
    });

    next();
  };
}
