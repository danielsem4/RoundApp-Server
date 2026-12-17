import type { RequestHandler } from 'express';
import type { ParamsDictionary, Query } from 'express-serve-static-core';
import type { z } from 'zod';

import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';

const LOCATIONS = ['params', 'query', 'body'] as const;

export interface RequestSchemas<P, Q, B> {
  params?: z.ZodType<P>;
  query?: z.ZodType<Q>;
  body?: z.ZodType<B>;
}

export interface ValidationIssue {
  location: (typeof LOCATIONS)[number];
  path: string;
  message: string;
}

// Validates the given parts of the request and replaces them with the parsed
// output, so handlers after it see coerced, defaulted and typed values:
//
//   router.post('/:id', validate({ params, body }), controller.update)
//
// Type the handler from the same schemas, e.g.
// RequestHandler<z.infer<typeof params>, unknown, z.infer<typeof body>>.
export function validate<P = ParamsDictionary, Q = Query, B = unknown>(
  schemas: RequestSchemas<P, Q, B>,
): RequestHandler<P, unknown, B, Q> {
  return (req, _res, next) => {
    const issues: ValidationIssue[] = [];
    const parsed = new Map<ValidationIssue['location'], unknown>();

    for (const location of LOCATIONS) {
      const result = schemas[location]?.safeParse(req[location]);
      if (result === undefined) continue;
      if (result.success) {
        parsed.set(location, result.data);
      } else {
        for (const issue of result.error.issues) {
          issues.push({ location, path: issue.path.join('.'), message: issue.message });
        }
      }
    }

    if (issues.length > 0) {
      next(new AppError(400, ErrorCode.VALIDATION_ERROR, 'Request validation failed', issues));
      return;
    }

    // Express 5 exposes req.query through a getter, so it cannot be assigned;
    // defining an own property works for all three locations.
    for (const [location, value] of parsed) {
      Object.defineProperty(req, location, {
        value,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }
    next();
  };
}
