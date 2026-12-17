# RoundApp Server

Backend for RoundApp, a clinical education platform. This repository currently contains the shared infrastructure only: error handling, request validation, logging, security middleware, database client, OpenAPI documentation and health endpoints. No business features or database models exist yet.

## Stack

Node.js 24 · Express 5 · TypeScript (strict) · PostgreSQL · Prisma 7 · Zod · Pino · OpenAPI · Vitest + Supertest · ESLint · Prettier

## Requirements

- Node.js 24 (`>=24.11`). The version is recorded in `.nvmrc`.
- A PostgreSQL server for the readiness check and, later, for data.

## Setup

```sh
npm install            # also generates the Prisma client
cp .env.example .env   # then edit the values
```

### Environment variables

Validated at startup with Zod (`src/config/env.ts`). The server refuses to start and lists every invalid variable if validation fails.

| Variable                         | Required | Default           | Description                                                    |
| -------------------------------- | -------- | ----------------- | -------------------------------------------------------------- |
| `NODE_ENV`                       | no       | `development`     | `development`, `test` or `production`                          |
| `PORT`                           | no       | `3000`            | HTTP port (1–65535)                                            |
| `DATABASE_URL`                   | yes      | —                 | `postgresql://USER:PASSWORD@HOST:PORT/DATABASE` URL            |
| `DATABASE_POOL_MAX`              | no       | `10`              | Maximum connections in the pool (1–100)                        |
| `DATABASE_CONNECTION_TIMEOUT_MS` | no       | `5000`            | Wait for a connection before failing                           |
| `LOG_LEVEL`                      | no       | by `NODE_ENV`     | `debug` in development, `info` in production, `silent` in test |
| `CORS_ORIGINS`                   | no       | none              | Comma-separated origins allowed by CORS                        |
| `SWAGGER_ENABLED`                | no       | off in production | Serve Swagger UI at `/docs`                                    |
| `TEST_DATABASE_URL`              | no       | —                 | Database for integration tests; its name must end in `_test`   |

`npm run dev` and `npm start` load `.env` when it exists; variables already set in the process environment take precedence.

## Scripts

| Script                 | Purpose                                            |
| ---------------------- | -------------------------------------------------- |
| `npm run dev`          | Run from source with reload on change              |
| `npm run build`        | Generate the Prisma client and compile to `dist/`  |
| `npm start`            | Run the compiled server                            |
| `npm run typecheck`    | Type-check sources, tests and config files         |
| `npm run lint`         | ESLint                                             |
| `npm run format`       | Format with Prettier                               |
| `npm run format:check` | Verify formatting                                  |
| `npm test`             | Run tests once                                     |
| `npm run test:watch`   | Run tests in watch mode                            |
| `npm run db:generate`  | Regenerate the Prisma client into `src/generated/` |
| `npm run db:migrate`   | Create and apply a migration in development        |
| `npm run db:deploy`    | Apply committed migrations (production, CI)        |

Most tests use Supertest against the application factory with a stubbed database client, so they need neither a network port nor a database. The integration tests in `src/database/prisma.integration.test.ts` use a real PostgreSQL and run only when `TEST_DATABASE_URL` is set; create that database once with `createdb roundapp_test`. They write only to a temporary table and never touch `DATABASE_URL`.

## Endpoints

| Method | Path            | Response                                                                                   |
| ------ | --------------- | ------------------------------------------------------------------------------------------ |
| GET    | `/health/live`  | `200 {"status":"ok"}` — the process is up                                                  |
| GET    | `/health/ready` | `200 {"status":"ok","database":"up"}`, or `503 {"status":"unavailable","database":"down"}` |

| GET | `/docs`, `/docs/openapi.json` | Swagger UI and the OpenAPI document, when `SWAGGER_ENABLED` |

`/api/v1` is reserved for business APIs. Response and error formats are described in [docs/api.md](docs/api.md).

## Documentation

- [CLAUDE.md](CLAUDE.md): mandatory engineering rules.
- [docs/architecture.md](docs/architecture.md): structure, layers, database and transactions, logging, errors.
- [docs/api.md](docs/api.md): API conventions.
