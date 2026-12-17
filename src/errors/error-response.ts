import { z } from 'zod';

import { ErrorCode } from './error-codes.js';

export const errorResponseSchema = z
  .object({
    error: z.object({
      code: z.enum(ErrorCode),
      message: z.string(),
      requestId: z.string(),
      details: z.unknown().optional(),
    }),
  })
  .meta({ id: 'ErrorResponse' });

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
