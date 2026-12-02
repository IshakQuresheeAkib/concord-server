# Spec: Concord Server Modernization — V1

## Objective

Modernize `concord-server` from a single-file CommonJS prototype (`index.js`, 424 lines) into a modular, strict TypeScript Express 5 API with layered separation of concerns, boundary input validation, route-level authentication and authorization, serverless-safe MongoDB connection pooling, structured logging, and automated contract tests.

Every existing route path, cookie contract, status behavior, and JSON response shape consumed by `concord-client` must remain 100% compatible without requiring any frontend code changes.

## Tech Stack

- **Runtime:** Node.js `>=20` (ESM, `"type": "module"`)
- **Language:** TypeScript `^5.9.3` (strict mode, `NodeNext` module resolution)
- **Framework:** Express `^5.3.0` (`@types/express` `^5.0.6`)
- **Database Driver:** Official `mongodb` `^6.20.0` (typed `Collection<T>` repositories, `ServerApiVersion.v1`)
- **Validation:** `zod` `^4.6.7`
- **Auth & Security:** `jsonwebtoken` `^9.0.2`, `cookie-parser` `^1.4.6`, `cors` `^2.8.5`, `helmet` `^8.3.0`, `express-rate-limit` `^8.7.5`
- **Payments:** `stripe` `^14.12.0` (or latest compatible SDK preserving `paymentIntents.create`)
- **Logging:** `pino` `^10.4.0`, `pino-http` `^11.0.0`
- **Dev & Verification:** `tsx` `^4.23.15`, `vitest` `^5.1.2`, `supertest` `^7.3.2`, `eslint` `^9` + `typescript-eslint` `^8`
- **Hosting:** Vercel Functions (default `app` export from `src/index.ts`, with local server entry in `src/server.ts`)

## Commands

```bash
npm run dev          # Start local dev server with hot reload (tsx watch src/server.ts)
npm run build        # Compile TypeScript to dist/ (tsc -p tsconfig.build.json)
npm start            # Run compiled server locally (node dist/server.js)
npm run typecheck    # Type-check source and tests (tsc --noEmit)
npm run lint         # Lint codebase (eslint .)
npm test             # Run unit and Supertest contract suite (vitest run)
npm run test:watch   # Run Vitest in watch mode (vitest)
npm run check        # Full local gate: typecheck, lint, test, build
```

## Project Structure

```text
concord-server/
├── src/
│   ├── create-app.ts                # Express app factory (injectable services/repos for tests)
│   ├── index.ts                     # Vercel default export (connects DB lazily, exports app)
│   ├── server.ts                    # Local HTTP server entry (listens on PORT, graceful shutdown)
│   ├── config/
│   │   └── env.ts                   # Zod-validated environment config (preserves existing .env keys)
│   ├── db/
│   │   ├── client.ts                # Cached MongoClient + ping + collection registry
│   │   ├── indexes.ts               # Idempotent startup indexes
│   │   └── counters.ts              # Atomic BiodataId counter seeded from existing max(BiodataId)
│   ├── middleware/
│   │   ├── auth.ts                  # verifyToken (cookie JWT) and requireAdmin
│   │   ├── error-handler.ts         # AppError classes + centralized 404 and error JSON formatter
│   │   ├── rate-limit.ts            # Targeted rate limiters for auth and payment routes
│   │   └── validate.ts              # Zod boundary validation middleware (body, query, params)
│   ├── modules/
│   │   ├── auth/                    # POST /jwt, POST /logout
│   │   ├── biodatas/                # Biodata catalog, stats, details, create/update, premium-request
│   │   ├── contact-requests/        # Contact request creation, status check, user/admin listing, approval
│   │   ├── favorites/               # Favorites CRUD
│   │   ├── payments/                # Stripe PaymentIntent creation
│   │   ├── success-stories/         # Public testimonials list
│   │   └── users/                   # User creation, listing, admin/premium checks, role updates
│   └── shared/
│       ├── logger.ts                # Pino logger with cookie/authorization redaction
│       └── types.ts                 # Shared domain types and Express request augmentation
├── tests/
│   ├── helpers/
│   │   ├── fake-db.ts               # In-memory repository fakes matching Mongo collection semantics
│   │   └── test-app.ts              # Builds Express app with fake repos/Stripe + JWT cookie helpers
│   ├── contracts/                   # Supertest endpoint contract tests covering all routes + auth rules
│   └── unit/                        # Pure unit tests (Zod coercion, query builder, error handler)
├── docs/
│   └── agents/                      # Repo agent setup docs
├── SPEC.md                          # This specification
├── tsconfig.json                    # Type-checking config (src + tests)
├── tsconfig.build.json              # Emit config (src -> dist)
└── vercel.json                      # Rewrites all routes to src/index.ts for Vercel Functions
```

Each feature module under `src/modules/<feature>/` keeps a thin, predictable shape:
- `<feature>.schemas.ts` — Zod boundary schemas and TypeScript DTOs
- `<feature>.repository.ts` — Typed MongoDB queries/mutations and projections
- `<feature>.service.ts` — Business logic, ownership checks, and bug fixes
- `<feature>.controller.ts` — Thin HTTP handlers mapping request inputs to service calls
- `<feature>.routes.ts` — Express router binding middlewares and controller handlers

## Code Style

Pure ES Modules everywhere (`"type": "module"`, static `import`/`export` syntax across `src/`, `tests/`, and `eslint.config.mjs`, zero CommonJS `require()` or `module.exports`). Strict TypeScript, explicit return types on module boundaries, async handlers forwarding errors naturally in Express 5, and Zod validation at HTTP boundaries only:

```typescript
// Validate at the HTTP boundary; services receive typed DTOs.
export function createUserController(service: UserService) {
  return {
    createUser: async (req: Request, res: Response): Promise<void> => {
      const dto = CreateUserBodySchema.parse(req.body);
      const result = await service.registerUser(dto);
      res.status(200).json(result);
    },
  };
}
```

Conventions:
- No `any`, `@ts-ignore`, `@ts-expect-error`, or `eslint-disable` suppressions.
- No `console.log` in application code; use the `pino` logger with secret/cookie redaction.
- Never assign directly to `req.query` (read-only getter in Express 5); parse via Zod and pass typed objects down.
- Parameterize all Mongo filters and escape regex metacharacters in search strings.

## Frontend Compatibility Contract (`concord-client`)

Every existing endpoint path and response contract below must stay compatible with `concord-client` without editing any client file:

| Route | Auth | Request / Quirks Handled | Response & Compatibility Guarantee |
| --- | --- | --- | --- |
| `GET /` | Public | Health/smoke root | `200` `"Hello World!"` |
| `GET /health` | Public | New operational check | `200 { status: "ok", db: "connected" }` or `503 { status: "degraded", db: "disconnected" }` |
| `POST /jwt` | Public (rate-limited) | Body `{ email }` | Signs 1h JWT with `SECRET_KEY`, sets `httpOnly` `token` cookie (`secure` in prod, `sameSite: none` in prod else `strict`), returns `{ message: "SUCCESS", token }` |
| `POST /logout` | Public | Optional `{ email }` | Clears `token` cookie with matching attributes, returns `{ message: "Logged out" }` |
| `GET /biodatas` | Public | Query `type`, `location`, `minAge`, `maxAge` (may pass `""` or `"undefined"`) | Inclusive numeric/string `Age` range (`>= minAge && <= maxAge`). Returns `[]` when `type === "undefined"`. Strips `ContactEmail` and `MobileNumber`. |
| `GET /biodatas-premium` | Public | None | Single DB query (`$in` premium emails), sorted by `Age` ascending, max 6 non-null docs, strips `ContactEmail` and `MobileNumber`. |
| `GET /biodatas-count` | Public | None | Concurrent counts: `{ totalBiodata, maleBiodata, femaleBiodata, premiumBiodata }` |
| `GET /biodatas/:email` | `verify` + owner/admin | `:email` may be `"undefined"` briefly | Enforces `email === req.decode.email` or admin. Returns biodata doc or `null`. |
| `GET /biodata-details/:id` | `verify` | `:id` may be `"undefined"` briefly | If invalid/non-numeric id, returns `200 null`. Otherwise returns full biodata doc (includes `ContactEmail`, `MobileNumber` required by `CheckoutForm.jsx` and `ViewBiodata.jsx`) or `null`. |
| `POST /biodatas` | `verify` + owner | Tolerant schema coercing string/number `Age` & `ExpectedPartnerAge` | Enforces `ContactEmail === req.decode.email`. Uses atomic `counters` sequence for `BiodataId` seeded from existing `max(BiodataId)`. Returns `{ acknowledged, insertedId }`. |
| `PUT /biodatas` | `verify` + owner | Tolerant schema; strips `_id`/`BiodataId` from `$set` | Filters by `{ ContactEmail: req.decode.email }`. Returns `{ acknowledged, matchedCount, modifiedCount }`. |
| `POST /favorites-biodata` | `verify` + owner | Body `{ Name, BiodataId, PermanentDivision, Occupation, userEmail }` | Enforces `userEmail === req.decode.email`. Duplicate returns **HTTP 200 `{ message: "Exist", status: 403 }`**. New insert returns `{ acknowledged, insertedId }`. |
| `GET /favorites-biodata` | `verify` + owner/admin | Query `email` | Enforces `email === req.decode.email` or admin. Returns array of favorites. |
| `DELETE /favorites-biodata/:id` | `verify` + owner/admin | `:id` Mongo ObjectId | Verifies `userEmail === req.decode.email` or admin before deletion. Returns `{ acknowledged, deletedCount }`. |
| `POST /biodatas/admin/premium-request` | `verify` + owner | Body `{ Name, Email, BiodataId }` | Enforces `Email === req.decode.email`. Duplicate returns **HTTP 200 `{ message: "exist", status: 403 }`**. New insert returns `{ acknowledged, insertedId }`. |
| `GET /biodatas/admin/premium-request` | `verify` + `verifyAdmin` | None | Returns array of pending premium requests. |
| `DELETE /biodatas/admin/premium-request/:email` | `verify` + `verifyAdmin` | `:email` | Deletes by `{ Email: email }`. Returns `{ acknowledged, deletedCount }`. |
| `GET /users` | `verify` + `verifyAdmin` | Optional `?userName=` | Escaped case-insensitive match when `userName` is non-empty. Returns user array. |
| `GET /users/premium/:email` | Public | `:email` may be `"undefined"` | Returns `{ premium: boolean }` (never crashes on missing user). |
| `GET /users/admin/:email` | `verify` | `:email` | Returns `401 { error: "Forbidden access", status: 401 }` if `email !== req.decode.email`; otherwise `{ admin: boolean }`. |
| `POST /users` | Public (rate-limited) | Body `{ name, email }` | Ignores any client-supplied `role`; sets `role: "user"` on insert. Existing returns `{ message: "User already exist", insertedId: null }`. New returns `{ acknowledged, insertedId }`. |
| `PATCH /users/admin/:email` | `verify` + `verifyAdmin` | Body `{ role }` (`admin` \| `premium` \| `user`) | Updates `role` for `:email`. Returns `{ acknowledged, matchedCount, modifiedCount }`. |
| `POST /create-payment-intent` | `verify` (rate-limited) | Body `{ price? }` | Enforces canonical server-side amount `50000` cents (`$500` USD) in Stripe PaymentIntent. Returns `{ clientSecret }`. |
| `POST /contact-request` | `verify` + owner | Body `{ BiodataId, Name, MobileNumber, ContactEmail, Status, UserEmail }` | Enforces `UserEmail === req.decode.email`, forces initial `Status: "Pending"`, fills missing contact fields from `biodatas` if needed, returns `{ acknowledged, insertedId }`. |
| `GET /contact-request` | `verify` | `?id=&UserEmail=`, `?UserEmail=`, or no query (admin) | With valid numeric `id` + `UserEmail` (owner/admin): returns `{ message: "requested" }` if present or **`200 {}`** if absent (fixes legacy hang). With `UserEmail` only (or `id=undefined`): returns user's requests, masking `ContactEmail`/`MobileNumber` on non-`Approved` rows for non-admins. With no `UserEmail`: requires admin and returns all requests unmasked. |
| `PATCH /contact-request/:id` | `verify` + `verifyAdmin` | Body `{ Status }` | Validates ObjectId and `Status`, updates request, returns `{ acknowledged, matchedCount, modifiedCount }`. |
| `GET /success-stories` | Public | None | Returns array of success stories. |

## Environment & Database Compatibility

- Required `.env` keys remain unchanged: `DB_USER`, `DB_PASS`, `SECRET_KEY`, `STRIPE_SECRET_KEY`.
- Optional `.env` keys with safe defaults: `PORT` (default `5000`), `NODE_ENV` (default `development`), `MONGODB_URI` (optional override; otherwise builds existing Atlas URI from `DB_USER` and `DB_PASS`), `CLIENT_ORIGINS` (comma-separated override; defaults to existing 4 origins: `http://localhost:5173`, `http://localhost:5174`, `https://assignment-12-847d7.web.app`, `https://assignment-12-847d7.firebaseapp.com`), `LOG_LEVEL`.
- MongoDB Atlas `MongoClient` promise is cached globally across serverless invocations and awaits connection + idempotent index creation before route handlers run.
- Legacy root `index.js` is replaced cleanly by `src/` once tests and build succeed, with `vercel.json` updated to point to the TypeScript Express entrypoint.

## Testing Strategy

- **Framework:** Vitest + Supertest (`tests/unit/` and `tests/contracts/`).
- **Unit tests (`tests/unit/`):** Boundary Zod schemas (numeric string coercion, tolerant optional fields, invalid ObjectId handling), biodata filter/query builder, error mapping, and `BiodataId` counter seeding logic.
- **Contract tests (`tests/contracts/`):** Full HTTP Supertest coverage for all 21 routes using injected in-memory fake repositories and fake Stripe gateway, verifying:
  - Exact response shapes and status codes expected by `concord-client` (including HTTP 200 `{ status: 403 }` duplicates, non-hanging `GET /contact-request`, `type=undefined`, `id=undefined`, `email=undefined`, and masked vs unmasked contact requests).
  - Security enforcement: missing/invalid cookie `401`/`403`, cross-user ownership rejection, non-admin blocked on admin routes, client-supplied `role` ignored on `POST /users`, and server-enforced `$500` payment amount.
- **No external DB dependency in CI/unit tests:** Tests run deterministically offline in seconds with zero network calls.

## Boundaries

- **Always:** Use pure ES Modules (`"type": "module"`, `import`/`export` only); keep `concord-client` unmodified; validate inputs at route boundaries; run `npm run check` (`typecheck`, `lint`, `test`, `build`) after implementation; update Graphify (`graphify update .`) when code files change.
- **Ask first:** Changing any frontend-visible endpoint path, response shape, cookie name, or `.env` key name; introducing a new database ODM or external paid service.
- **Never:** Introduce CommonJS (`require()` or `module.exports`); edit files inside `concord-client`; commit `.env` or secret values; log JWT cookies, passwords, or Stripe secrets; add `@ts-ignore` or `eslint-disable` suppressions; skip failing tests.

## Success Criteria

1. `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` all pass with zero warnings or errors.
2. Every one of the 20 existing routes plus `GET /health` has passing contract tests covering success, edge cases, authentication, and authorization.
3. No file in `concord-client` is modified, and all API interactions extracted from `concord-client` match the contract table above.
4. Legacy bugs (`GET /contact-request` hang, `GET /biodatas-premium` N+1/nulls, `GET /biodatas` strict `<`/`>` and string-age mismatch, `POST /biodatas` empty-DB crash and ID race, unauthenticated write/admin routes, client-controlled payment amount) are eliminated and covered by regression tests.
5. Local startup (`src/server.ts`) and Vercel export (`src/index.ts` + `vercel.json`) both build cleanly.

## Out of Scope (Deferred)

- **Modifying `concord-client`** (explicitly prohibited by user constraint; client improvements such as sending Firebase ID tokens to `/jwt`, enabling the 401 interceptor, or passing `paymentIntentId` to `/contact-request` are deferred to a future V2 paired with client updates).
- **OpenAPI / Swagger UI (`/api-docs`)** (excluded to avoid dependency and maintenance overhead).
- **Mongoose ODM migration** (excluded to preserve zero-friction compatibility with existing `concordDB` documents).
- **Database data migration scripts** (toy project with no live user traffic).

## Open Questions

None. All architectural, security, validation, observability, and compatibility decisions were resolved during design review.
