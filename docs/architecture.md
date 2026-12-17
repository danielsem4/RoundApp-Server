# Architecture

The rules themselves are in [CLAUDE.md](../CLAUDE.md). This document explains how the pieces fit and shows the patterns to copy. API behaviour is in [api.md](api.md).

## Structure

```
prisma/schema.prisma        Prisma schema (no models yet)
prisma/migrations/          Committed migrations (created with the first model)
src/
  server.ts                 Entry point: env, logger, database, listen, signals
  app.ts                    createApp(): builds the Express app, opens no port
  shutdown.ts               Graceful shutdown
  config/                   Environment schema, logger construction
  database/prisma.ts        Prisma client construction, DbClient type
  errors/                   AppError, error codes, error response schema
  middleware/               Request context, validation, not-found, error handler
  openapi/                  OpenAPI document and the /docs router
  modules/<name>/           One folder per business capability
  generated/prisma/         Generated Prisma client (not committed)
```

## Request flow

`request-context` → `helmet` → `cors` → `express.json` → routes → `notFound` → error handler.

`createApp` receives everything it needs (`prisma`, `logger`, configuration values) as arguments, which is what lets tests build the app with stubs and no port.

## Modules

| File                   | Responsibility                                                 |
| ---------------------- | -------------------------------------------------------------- |
| `<name>.routes.ts`     | Endpoints, `validate()` and other middleware; wires the module |
| `<name>.controller.ts` | HTTP in, service call, HTTP out                                |
| `<name>.service.ts`    | Business logic and transaction boundaries                      |
| `<name>.repository.ts` | Prisma queries                                                 |
| `<name>.schemas.ts`    | Zod schemas and the types inferred from them                   |
| `<name>.openapi.ts`    | Registers the module's paths in the OpenAPI document           |

Each layer is a `create<Thing>` factory that takes the layer below as an argument; `src/modules/health/` is the working example (it has no repository because it has no data). The module's router is mounted on the `/api/v1` router in `src/app.ts`, and its OpenAPI registration is called from `src/openapi/openapi.ts`.

## Validation

```ts
// thing.schemas.ts
export const thingParamsSchema = z.object({ id: z.uuid() });
export const updateThingBodySchema = z.strictObject({ name: z.string().trim().min(1) });
export type UpdateThingBody = z.infer<typeof updateThingBodySchema>;

// thing.routes.ts
router.patch(
  '/:id',
  validate({ params: thingParamsSchema, body: updateThingBodySchema }),
  controller.update,
);
```

`validate` replaces `req.params`, `req.query` and `req.body` with the parsed output. Type the handler as `RequestHandler<Params, unknown, Body, Query>` using the inferred types. `src/middleware/validate.test.ts` shows a complete example.

## Errors

Throw `new AppError(status, ErrorCode.X, message, details?)` from a service or controller. Express 5 forwards errors thrown from async handlers, so there is no wrapper and no `try/catch` in controllers. The error handler in `src/middleware/error-handler.ts` is the only code that writes an error response. An error that is not an `AppError` is logged in full and answered with a generic 500.

To add a code, add it to `src/errors/error-codes.ts` and to the table in [api.md](api.md).

## Logging

One Pino logger is created in `server.ts` and passed down. `request-context` writes one line per request: `requestId`, `method`, `path`, `status`, `durationMs`. Include `requestId` (from `res.locals.requestId`) in any other line written while handling a request. Unexpected errors are logged once, by the error handler.

Levels: `error` for failures needing attention, `warn` for client errors and degraded behaviour, `info` for lifecycle events, `debug` for development detail.

## Database

`createPrismaClient` builds the single client for the process, with pool size and connection timeout from the environment. `createShutdown` disconnects it after the HTTP server has stopped.

### Repositories and transactions

Repositories are factories that take a `DbClient`, which is either the root client or a transaction client:

```ts
// thing.repository.ts
export function createThingRepository(db: DbClient) {
  return {
    insert: (data: NewThing) => db.thing.create({ data }),
  };
}
```

A service that needs several writes to succeed or fail together opens the transaction and builds its repositories from the transaction client. Everything inside the callback, across any number of repositories, shares that transaction. If the callback throws, all of it is rolled back.

```ts
// thing.service.ts
export function createThingService(prisma: PrismaClient) {
  const things = createThingRepository(prisma); // for work outside a transaction

  return {
    async createWithOwner(input: CreateThingInput) {
      return prisma.$transaction(async (tx) => {
        const thing = await createThingRepository(tx).insert(input.thing);
        await createOwnerRepository(tx).insert({ thingId: thing.id, ...input.owner });
        return thing;
      });
    },
  };
}
```

When a service calls another module's service inside a transaction, it passes `tx` as an argument and the callee builds its repositories from it. Do not call external services (email, HTTP) inside a transaction.

`src/database/prisma.integration.test.ts` verifies commit and rollback against a real database.

### Migrations

- Change `prisma/schema.prisma`, then run `npm run db:migrate -- --name <verb_noun>` (for example `add_users`). Commit the generated folder with the code that needs it.
- Deploy with `npm run db:deploy`. It applies committed migrations only.
- Never edit or delete a migration that has been applied anywhere; add a new one. Never use `prisma db push`.
- One logical change per migration. Destructive changes (dropping or renaming columns) are done in two releases: stop using the column, then remove it.

## Testing

Tests sit beside the code as `*.test.ts`. HTTP behaviour is tested with Supertest against `createApp` or a small app assembled from the middleware under test. `src/test-support.ts` provides a logger that captures its output. Tests that need PostgreSQL are named `*.integration.test.ts`, use `TEST_DATABASE_URL` only, and are skipped when it is unset.
