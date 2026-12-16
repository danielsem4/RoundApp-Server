import type { Request, Response } from 'express';

import type { HealthService } from './health.service.js';

export interface HealthController {
  live: (req: Request, res: Response) => void;
  ready: (req: Request, res: Response) => Promise<void>;
}

export function createHealthController(service: HealthService): HealthController {
  return {
    live(_req, res) {
      res.status(200).json({ status: 'ok' });
    },

    async ready(_req, res) {
      if (await service.isDatabaseReachable()) {
        res.status(200).json({ status: 'ok', database: 'up' });
      } else {
        res.status(503).json({ status: 'unavailable', database: 'down' });
      }
    },
  };
}
