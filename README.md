# Concord Server

TypeScript ES Module backend API for the Concord matrimony platform. Preserves full route and cookie compatibility with `concord-client` while organizing endpoints into modular services, Zod boundary validation, security middleware, and automated contract tests.

## Stack

- Node.js `>=20` with pure ES Modules (`"type": "module"`)
- TypeScript `^5.9.3` (`NodeNext` strict configuration)
- Express `^5.3.0`
- MongoDB Node.js Driver `^6.20.0` (`ServerApiVersion.v1`)
- Zod `^4.6.7` for request and environment validation
- `jsonwebtoken` + `cookie-parser` + `cors` + `helmet` + `express-rate-limit`
- Stripe SDK `^14.12.0`
- Pino (`pino` + `pino-http`) structured JSON logging with secret redaction
- Vitest + Supertest for unit and HTTP contract testing

## Quick Start

1. Copy `.env.example` to `.env` and fill in your credentials (`DB_USER`, `DB_PASS`, `SECRET_KEY`, `STRIPE_SECRET_KEY`).
2. Install dependencies:

```bash
npm install
```

3. Run checks or start the local development server:

```bash
npm run dev       # Local server with watch reload (src/server.ts)
npm run check     # Typecheck, ESLint, Vitest suite, and TypeScript build
npm start         # Run compiled output from dist/server.js
```

## Architecture

- `src/config/env.ts` validates required and optional environment variables.
- `src/db/` caches the MongoDB `MongoClient` promise across serverless invocations, ensures indexes on startup, and allocates monotonic `BiodataId` values atomically via `counters`.
- `src/middleware/` handles JWT cookie verification (`verifyToken`), admin checks (`requireAdmin`), Zod validation, targeted rate limiting, and centralized error responses.
- `src/modules/` separates each feature (`auth`, `users`, `biodatas`, `favorites`, `payments`, `contact-requests`, `success-stories`) into schemas, repositories, services, controllers, and routers.
- `src/index.ts` exports the Vercel Functions Express app (`export default app`) with lazy runtime initialization, while `src/server.ts` runs local HTTP listening and graceful shutdown.
- `tests/` runs deterministic unit tests and Supertest contract suites against in-memory repository fakes.

## Verification

- `npm run typecheck` runs `tsc --noEmit` across `src/` and `tests/`.
- `npm run lint` runs ESLint (`strictTypeChecked`) with zero warnings allowed.
- `npm test` runs all unit and HTTP contract tests via Vitest.
- `npm run build` emits compiled ES Modules to `dist/`.
