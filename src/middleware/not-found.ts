import type { NextFunction, Request, Response } from 'express';

import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';

export function notFound(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, ErrorCode.NOT_FOUND, `Route ${req.method} ${req.path} not found`));
}
