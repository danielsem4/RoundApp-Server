import { defineConfig } from 'vitest/config';

// Integration tests read TEST_DATABASE_URL; load it from .env when present.
try {
  process.loadEnvFile();
} catch {
  // No .env file: rely on the process environment.
}

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
