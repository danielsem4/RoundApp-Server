import { createServer, get, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createShutdown } from './shutdown.js';
import { createLogCapture } from './test-support.js';

let server: Server | undefined;

async function listen(handler: Parameters<typeof createServer>[1]): Promise<Server> {
  const started = createServer(handler);
  server = started;
  await new Promise<void>((resolve) => started.listen(0, resolve));
  return started;
}

afterEach(() => {
  server?.closeAllConnections();
  server?.close();
});

describe('createShutdown', () => {
  it('stops the server, then disconnects the database, and reports success', async () => {
    const running = await listen((_req, res) => res.end('ok'));
    const $disconnect = vi.fn(() => {
      expect(running.listening).toBe(false);
      return Promise.resolve();
    });
    const { logger } = createLogCapture();
    const shutdown = createShutdown({
      server: running,
      prisma: { $disconnect },
      logger,
      timeoutMs: 1000,
    });

    await expect(shutdown('SIGTERM')).resolves.toBe(0);

    expect(running.listening).toBe(false);
    expect($disconnect).toHaveBeenCalledOnce();
  });

  it('runs once when a second signal arrives during shutdown', async () => {
    const running = await listen((_req, res) => res.end('ok'));
    const $disconnect = vi.fn(() => Promise.resolve());
    const { logger } = createLogCapture();
    const shutdown = createShutdown({
      server: running,
      prisma: { $disconnect },
      logger,
      timeoutMs: 1000,
    });

    const codes = await Promise.all([shutdown('SIGTERM'), shutdown('SIGINT')]);

    expect(codes).toEqual([0, 0]);
    expect($disconnect).toHaveBeenCalledOnce();
  });

  it('lets an in-flight request finish before disconnecting', async () => {
    const running = await listen((_req, res) => setTimeout(() => res.end('done'), 50));
    const $disconnect = vi.fn(() => Promise.resolve());
    const { logger } = createLogCapture();
    const shutdown = createShutdown({
      server: running,
      prisma: { $disconnect },
      logger,
      timeoutMs: 1000,
    });
    const { port } = running.address() as AddressInfo;

    const body = new Promise<string>((resolve, reject) => {
      get({ port, agent: false }, (res) => {
        let text = '';
        res.on('data', (chunk: Buffer) => (text += chunk.toString()));
        res.on('end', () => {
          resolve(text);
        });
      }).on('error', reject);
    });
    await new Promise((resolve) => running.once('request', resolve));

    await expect(shutdown('SIGTERM')).resolves.toBe(0);
    await expect(body).resolves.toBe('done');
  });

  it('closes stuck connections after the timeout and reports failure', async () => {
    const running = await listen(() => {
      // Never responds.
    });
    const $disconnect = vi.fn(() => Promise.resolve());
    const { logger } = createLogCapture();
    const shutdown = createShutdown({
      server: running,
      prisma: { $disconnect },
      logger,
      timeoutMs: 50,
    });
    const { port } = running.address() as AddressInfo;

    get({ port, agent: false }).on('error', () => {
      // The connection is expected to be cut.
    });
    await new Promise((resolve) => running.once('request', resolve));

    await expect(shutdown('SIGTERM')).resolves.toBe(1);
    expect($disconnect).toHaveBeenCalledOnce();
  });

  it('reports failure when the database disconnect fails, without leaking the error', async () => {
    const running = await listen((_req, res) => res.end('ok'));
    const $disconnect = vi.fn(() => Promise.reject(new Error('disconnect failed')));
    const { logger, lines } = createLogCapture();
    const shutdown = createShutdown({
      server: running,
      prisma: { $disconnect },
      logger,
      timeoutMs: 1000,
    });

    await expect(shutdown('SIGTERM')).resolves.toBe(1);

    expect(lines.at(-1)).toMatchObject({ level: 50, err: { message: 'disconnect failed' } });
  });
});
