import { STATUS_CODES } from 'node:http';

import type { NextFunction, Request, Response } from 'express';

// Errors raised by Express middleware (e.g. the JSON body parser) carry a 4xx
// status and `expose: true` when they are the client's fault.
function clientErrorStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  if (!('expose' in err) || err.expose !== true) return undefined;
  if (!('status' in err) || typeof err.status !== 'number') return undefined;
  return err.status >= 400 && err.status < 500 ? err.status : undefined;
}

// Express identifies error handlers by their four-argument signature.
export function errorHandler(err: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  const status = clientErrorStatus(err);
  if (status !== undefined) {
    const message = STATUS_CODES[status] ?? 'Request error';
    res.status(status).json({
      error: { code: message.toUpperCase().replaceAll(/[^A-Z]+/g, '_'), message },
    });
    return;
  }

  console.error(err);
  res.status(500).json({
    error: { code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' },
  });
}
