# RoundApp Server

Backend for a clinical education platform. Modular monolith: Node 24, Express 5, TypeScript (strict), PostgreSQL, Prisma 7, Zod 4, Pino, Vitest.

Details live in [docs/architecture.md](docs/architecture.md) (how the code is organised) and [docs/api.md](docs/api.md) (how the API behaves). Read the relevant one before adding a module or an endpoint.

## Commands

Use Node 24 (`.nvmrc`). Before calling work done, all of these must pass:

```sh
npm run build && npm run typecheck && npm run lint && npm run format:check && npm test
```

## Rules

Architecture

- Every business capability is a module in `src/modules/<name>/`, layered **Routes → Controller → Service → Repository**. Dependencies point one way only; no circular imports.
- Controllers are thin: read the validated request, call one service method, send the response. No business logic, no Prisma.
- Business logic lives in services. Services know nothing about Express.
- Database access lives in repositories, and only there. A module reaches another module through its service, never its repository.
- Transactions are opened by services with `prisma.$transaction`; repositories receive the client they must use. Never open a transaction in a controller or a repository.
- Only `src/server.ts` reads `process.env`. Everything else receives configuration as arguments.

Code

- Strict TypeScript. No `any`, no non-null assertions, no unchecked casts of external data.
- Validate every request with `validate()` and Zod schemas in `<name>.schemas.ts`. Infer types with `z.infer`; never write a type that repeats a schema.
- Throw `AppError` with a code from `src/errors/error-codes.ts` for expected failures. Never build an error response by hand and never send internal error text to a client.
- Log through the injected Pino logger. Never log request or response bodies, credentials, tokens or personal data.
- One implementation of each business rule and each query. Reuse it; do not copy it.
- No abstractions without a second real use: no base classes, generic repositories, DI containers or wrappers around Prisma, Zod or Pino.
- No unused files, placeholder modules, speculative tables or commented-out code. Create a file when the module needs it.

Naming

- Files are kebab-case: `<name>.routes.ts`, `.controller.ts`, `.service.ts`, `.repository.ts`, `.schemas.ts`, `.openapi.ts`, and `*.test.ts` beside the code they cover.
- Factories are `create<Thing>`; schemas end in `Schema`; error codes are `UPPER_SNAKE_CASE`.
- Database: Prisma models in `PascalCase` singular, mapped to `snake_case` plural tables.

Every change

- New behaviour comes with automated tests, including the failure paths.
- New or changed endpoints are registered in the module's `<name>.openapi.ts`, reusing the validation schemas.
- Schema changes go through a committed Prisma migration. Never edit an applied migration and never use `prisma db push`.
- Tests must never use `DATABASE_URL`. Database tests use `TEST_DATABASE_URL` only.
