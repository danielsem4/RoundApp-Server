# RoundApp Server

Express + TypeScript backend with Prisma 7 (PostgreSQL), Zod, JWT-in-HttpOnly-cookie auth with email OTP.

Architecture mirrors the sheba server: layered modules of `routes → controller → service → repository`, with shared `errors`, `middlewares`, and `utils`.

## Prerequisites

- Node.js 20+
- PostgreSQL 14+ (local or hosted)

## Setup

```bash
npm install
cp .env .env.local        # optional — or just edit .env directly
# fill in DATABASE_URL and JWT_SECRET in .env

npm run db:migrate        # creates the initial migration + tables
npm run db:seed           # creates the bootstrap super-admin
npm run dev               # starts the dev server on $PORT (default 5000)
```

## Scripts

- `npm run dev` — start with nodemon + ts-node
- `npm run build` — compile TS to `dist/`
- `npm start` — run the compiled build
- `npm run db:migrate` — `prisma migrate dev`
- `npm run db:generate` — regenerate Prisma client
- `npm run db:studio` — open Prisma Studio
- `npm run db:seed` — run `prisma/seed.ts`

## Layout

```
src/
├── index.ts                          # Express bootstrap
├── lib/prisma.ts                     # Prisma client (with @prisma/adapter-pg)
├── shared/
│   ├── errors/                       # AppError, ConstraintValidationError
│   ├── middlewares/                  # authenticate, authorize, validateRequest, errorHandler
│   └── utils/                        # cookie, email (AWS SES + console fallback)
└── modules/
    └── auth/                         # email+password → OTP → JWT cookie
```

Add new feature modules under `src/modules/<name>/` following the same
`routes / controller / service / repository / schema` pattern.

## Auth flow

1. `POST /api/auth/login` with `{ email, password }` → returns `{ requiresOtp, otpToken, email: "ab***@…" }` and emails a 6-digit code (logged to console in dev).
2. `POST /api/auth/verify-otp` with `{ otpToken, code }` → sets HttpOnly `token` cookie and returns the user.
3. Subsequent requests carry the cookie; `authenticate` middleware verifies and attaches `req.currentUser`.
4. `POST /api/auth/logout` clears the cookie.
5. `POST /api/auth/forgot-password` + `POST /api/auth/reset-password` reuse the OTP flow.

JWT lifetime is 8 hours. Cookie is `secure` in production, `lax`/`strict` SameSite, `path: /`.
