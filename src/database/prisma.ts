import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient, type Prisma } from '../generated/prisma/client.js';

export interface DatabaseConfig {
  url: string;
  poolMax: number;
  connectionTimeoutMs: number;
}

// What repositories accept: the root client, or the client of a transaction
// opened by a service with `prisma.$transaction`. See docs/architecture.md.
export type DbClient = PrismaClient | Prisma.TransactionClient;

export function createPrismaClient({
  url,
  poolMax,
  connectionTimeoutMs,
}: DatabaseConfig): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: url,
    max: poolMax,
    connectionTimeoutMillis: connectionTimeoutMs,
  });
  return new PrismaClient({ adapter });
}
