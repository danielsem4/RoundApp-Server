import type { PrismaClient } from '../../generated/prisma/client.js';

export type HealthDatabaseClient = Pick<PrismaClient, '$queryRaw'>;

export interface HealthService {
  isDatabaseReachable(): Promise<boolean>;
}

export function createHealthService(db: HealthDatabaseClient): HealthService {
  return {
    async isDatabaseReachable() {
      try {
        await db.$queryRaw`SELECT 1`;
        return true;
      } catch {
        return false;
      }
    },
  };
}
