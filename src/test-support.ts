import { pino, type Logger } from 'pino';

export type LogLine = Record<string, unknown>;

// A real Pino logger that collects its output, so tests can assert on exactly
// what would be written to the log.
export function createLogCapture(): { logger: Logger; lines: LogLine[] } {
  const lines: LogLine[] = [];
  const logger = pino(
    { level: 'debug' },
    {
      write(line: string) {
        lines.push(JSON.parse(line) as LogLine);
      },
    },
  );
  return { logger, lines };
}
