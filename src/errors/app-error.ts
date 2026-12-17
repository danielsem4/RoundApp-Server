import type { ErrorCode } from './error-codes.js';

// An error whose status, code, message and details are safe to send to the
// client. Anything else that reaches the error handler becomes a generic 500.
export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: unknown;

  constructor(status: number, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
