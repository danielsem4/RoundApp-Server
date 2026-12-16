# RoundApp Server

Backend for RoundApp, a clinical education platform. This repository currently contains only the project foundation: an Express application, environment validation, a Prisma client and health endpoints. No business features or database models exist yet.

## Stack

Node.js 24 · Express 5 · TypeScript (strict) · PostgreSQL · Prisma 7 · Zod · Vitest + Supertest · ESLint · Prettier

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

| Variable       | Required | Default       | Description                                         |
| -------------- | -------- | ------------- | --------------------------------------------------- |
| `NODE_ENV`     | no       | `development` | `development`, `test` or `production`               |
| `PORT`         | no       | `3000`        | HTTP port (1–65535)                                 |
| `DATABASE_URL` | yes      | —             | `postgresql://USER:PASSWORD@HOST:PORT/DATABASE` URL |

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

Tests use Supertest against the application factory with a stubbed database client, so they need neither a network port nor a database.

## Endpoints

| Method | Path            | Response                                                                                   |
| ------ | --------------- | ------------------------------------------------------------------------------------------ |
| GET    | `/health/live`  | `200 {"status":"ok"}` — the process is up                                                  |
| GET    | `/health/ready` | `200 {"status":"ok","database":"up"}`, or `503 {"status":"unavailable","database":"down"}` |

`/api/v1` is reserved for business APIs. Errors are returned as `{"error":{"code","message"}}`.

## Structure

```
prisma/schema.prisma      Prisma schema (no models yet)
prisma.config.ts          Prisma CLI configuration
src/
  server.ts               Entry point: env, database client, listen, shutdown
  app.ts                  createApp() — builds the Express app, opens no port
  config/env.ts           Environment schema and parsing
  database/prisma.ts      Prisma client construction
  middleware/             Cross-cutting Express middleware
  modules/health/         Health endpoints
  generated/prisma/       Generated Prisma client (not committed)
```

## Architecture conventions

The project is a modular monolith. Each business capability lives in `src/modules/<name>/` and is layered:

**Routes → Controller → Service → Repository**

| File                   | Responsibility                                                 |
| ---------------------- | -------------------------------------------------------------- |
| `<name>.routes.ts`     | Endpoint definitions and middleware; wires the module together |
| `<name>.controller.ts` | Translates HTTP to service calls and back; no business logic   |
| `<name>.service.ts`    | Business logic; knows nothing about Express                    |
| `<name>.repository.ts` | Database access through Prisma; the only layer that queries    |
| `<name>.schemas.ts`    | Zod request schemas; TypeScript types are inferred from them   |

Rules:

- Create a file only when the module needs it. The health module has no repository because it has no data model.
- Dependencies point one way (routes → controller → service → repository). A module uses another module through its service, never its repository.
- Dependencies are passed in as function arguments (see `createApp` and `createHealthRouter`); there are no base classes and no container.
- Only `src/server.ts` reads `process.env`, through `parseEnv`.
- No explicit `any`; ESLint enforces it.
- Module routers are mounted on the `/api/v1` router in `src/app.ts`.
- Tests sit next to the code they cover as `*.test.ts`.

## Database

Prisma 7 connects through the `@prisma/adapter-pg` driver adapter (`src/database/prisma.ts`). The schema has no models; add them, and the first migration, together with the first feature that needs them.
