import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../app.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { createLogCapture } from '../test-support.js';
import { createPrismaClient, type DbClient } from './prisma.js';

// Runs against a real PostgreSQL only when TEST_DATABASE_URL is set (see
// .env.example). Everything is written to a session-local temporary table, so
// the database is left exactly as it was found.
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function assertIsolatedTestDatabase(url: string): void {
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith('_test')) {
    throw new Error(`TEST_DATABASE_URL must name a database ending in "_test", got "${name}"`);
  }
  if (url === process.env.DATABASE_URL) {
    throw new Error('TEST_DATABASE_URL must not be the same database as DATABASE_URL');
  }
}

// Written the way repositories are: they take whichever client they are given.
function insertLabel(db: DbClient, label: string): Promise<number> {
  return db.$executeRaw`INSERT INTO tx_probe (label) VALUES (${label})`;
}

async function countLabel(db: DbClient, label: string): Promise<number> {
  const rows = await db.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM tx_probe WHERE label = ${label}`;
  return rows[0]?.count ?? 0;
}

function appFor(prisma: PrismaClient) {
  const { logger } = createLogCapture();
  return createApp({ prisma, logger, corsOrigins: [], swaggerEnabled: false });
}

describe.skipIf(testDatabaseUrl === undefined)('PostgreSQL integration', () => {
  let prisma: PrismaClient;

  beforeAll(async () => {
    const url = testDatabaseUrl ?? '';
    assertIsolatedTestDatabase(url);
    // One connection, so the temporary table is visible to every query.
    prisma = createPrismaClient({ url, poolMax: 1, connectionTimeoutMs: 2000 });
    await prisma.$executeRaw`CREATE TEMP TABLE tx_probe (label text NOT NULL)`;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('reports ready when the database is reachable', async () => {
    const response = await request(appFor(prisma)).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('reports not ready, within the connection timeout, when the database is unreachable', async () => {
    const unreachable = createPrismaClient({
      url: 'postgresql://nobody:nothing@127.0.0.1:1/unreachable_test',
      poolMax: 1,
      connectionTimeoutMs: 500,
    });

    const response = await request(appFor(unreachable)).get('/health/ready');
    await unreachable.$disconnect();

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'unavailable', database: 'down' });
  });

  it('commits every write when the transaction callback resolves', async () => {
    await prisma.$transaction(async (tx) => {
      await insertLabel(tx, 'committed');
      await insertLabel(tx, 'committed');
    });

    expect(await countLabel(prisma, 'committed')).toBe(2);
  });

  it('rolls back every write when the transaction callback throws', async () => {
    const failure = new Error('business rule violated');

    await expect(
      prisma.$transaction(async (tx) => {
        await insertLabel(tx, 'rolled-back');
        await insertLabel(tx, 'rolled-back');
        expect(await countLabel(tx, 'rolled-back')).toBe(2);
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(await countLabel(prisma, 'rolled-back')).toBe(0);
  });

  it('rolls back when a statement inside the transaction fails', async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await insertLabel(tx, 'failed-statement');
        await tx.$executeRaw`INSERT INTO tx_probe (label) VALUES (NULL)`;
      }),
    ).rejects.toThrow();

    expect(await countLabel(prisma, 'failed-statement')).toBe(0);
  });
});
