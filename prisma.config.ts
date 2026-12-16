import { defineConfig } from 'prisma/config';

// The Prisma CLI does not load .env on its own.
try {
  process.loadEnvFile();
} catch {
  // No .env file: rely on the process environment.
}

// Read directly rather than through Prisma's env() helper, which throws when
// the variable is unset and would break `prisma generate` on a fresh clone.
const databaseUrl = process.env.DATABASE_URL;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  ...(databaseUrl ? { datasource: { url: databaseUrl } } : {}),
});
