import { z } from 'zod';

export const livenessResponseSchema = z.object({ status: z.literal('ok') });

export const readyResponseSchema = z.object({
  status: z.literal('ok'),
  database: z.literal('up'),
});

export const notReadyResponseSchema = z.object({
  status: z.literal('unavailable'),
  database: z.literal('down'),
});

export type LivenessResponse = z.infer<typeof livenessResponseSchema>;
export type ReadyResponse = z.infer<typeof readyResponseSchema>;
export type NotReadyResponse = z.infer<typeof notReadyResponseSchema>;
