# Implementation Plan: Concord Server Modernization

Source spec: [SPEC.md](../SPEC.md)
Tasks tracked in GitHub Issues on `IshakQuresheeAkib/concord-server` (configured in `AGENTS.md` and `docs/agents/issue-tracker.md`).

## Overview

Replace the monolithic CommonJS `index.js` server with a strict TypeScript, pure ES Module (`"type": "module"`) Express 5 API split into layered modules (`config`, `db`, `middleware`, `modules`, `shared`), backed by typed MongoDB repositories, Zod v4 boundary validation, Pino structured logging, Helmet, targeted rate limiting, Vercel + local dual entrypoints, and a deterministic Vitest + Supertest contract suite. Every endpoint path, cookie contract, and response shape consumed by `concord-client` remains strictly compatible.

## Architecture Decisions

- **Pure ES Modules + Strict TypeScript (`NodeNext`):** `"type": "module"` in `package.json`, static `import`/`export` across `src/`, `tests/`, and `eslint.config.mjs`, zero `require()` or `module.exports`.
- **Express 5 + Centralized Error Handling:** Express `5.3.0` forwards async rejections directly to the central error middleware without wrapper boilerplate; `req.query` is never mutated directly.
- **Typed Native MongoDB Driver + Atomic Counter:** Keep the official `mongodb` driver with `Collection<T>` repositories, global promise caching for Vercel cold starts, idempotent startup indexes, and a `counters` collection seeded from existing `max(BiodataId)`.
- **Cookie Auth + Ownership/Admin Enforcement:** Keep `POST /jwt` and `POST /logout` `httpOnly` `token` cookie contracts unchanged for `concord-client`, while adding `verify`, `verifyAdmin`, and email ownership checks across user mutations, details, favorites, contact requests, payments, and admin routes.
- **Tolerant Boundary Validation + PII Protection:** Coerce numeric strings (`Age`, `ExpectedPartnerAge`, `BiodataId`), handle `"undefined"` query/path values gracefully, strip `ContactEmail`/`MobileNumber` from public browse lists (`GET /biodatas`, `GET /biodatas-premium`), mask pending contact info for non-admins, and preserve `ContactEmail`/`MobileNumber` on `GET /biodata-details/:id` for `CheckoutForm.jsx`.
- **Dual Entrypoints:** Export default `app` from `src/index.ts` (awaiting DB readiness lazily) for Vercel Functions, and isolate local HTTP server listening and `SIGINT`/`SIGTERM` shutdown inside `src/server.ts`.

## Task List

### Phase 1: Foundation
- **#1** Bootstrap ESM TypeScript toolchain, env validation, and Vitest harness (`https://github.com/IshakQuresheeAkib/concord-server/issues/1`)
- **#2** Add shared logger, types, central error handler, validation, and rate limiting (`https://github.com/IshakQuresheeAkib/concord-server/issues/2`) — blocked by `#1`
- **#3** Implement serverless MongoClient cache, startup indexes, and atomic BiodataId counter (`https://github.com/IshakQuresheeAkib/concord-server/issues/3`) — blocked by `#1`, `#2`
- **#4** Implement auth middleware, Express app shell, health/auth routes, and Supertest harness (`https://github.com/IshakQuresheeAkib/concord-server/issues/4`) — blocked by `#2`, `#3`

### Checkpoint 1: Foundation Ready
- [x] `npm run typecheck`, `npm run lint`, and `npm test` pass cleanly for config, middleware, DB counter/index helpers, `/`, `/health`, `/jwt`, and `/logout`.

### Phase 2: Domain Modules (Vertical Slices)
- **#5** Implement users module and contract tests (`https://github.com/IshakQuresheeAkib/concord-server/issues/5`) — blocked by `#4`
- **#6** Implement biodatas and premium-requests module with query fixes and contract tests (`https://github.com/IshakQuresheeAkib/concord-server/issues/6`) — blocked by `#3`, `#4`, `#5`
- **#7** Implement favorites and success-stories modules with contract tests (`https://github.com/IshakQuresheeAkib/concord-server/issues/7`) — blocked by `#4`, `#5`
- **#8** Implement Stripe payments and contact-requests modules with contract tests (`https://github.com/IshakQuresheeAkib/concord-server/issues/8`) — blocked by `#4`, `#5`, `#6`

### Checkpoint 2: Full API Parity & Security
- [x] All 20 existing routes plus `GET /health` pass Supertest contract tests covering happy paths, frontend edge cases, auth/ownership rules, and regression fixes.

### Phase 3: Entrypoints, Cleanup & Ship-Readiness
- **#9** Wire Vercel and local entrypoints, remove legacy index.js, and verify full suite (`https://github.com/IshakQuresheeAkib/concord-server/issues/9`) — blocked by `#5`, `#6`, `#7`, `#8`

### Checkpoint 3: Release Verification
- [x] `npm run check` (`typecheck`, `lint`, `test`, `build`) passes with zero warnings/errors.
- [x] `npm audit --omit=dev` has no unmitigated high/critical reachable issues.
- [x] `concord-client` directory has zero git/file changes.
- [x] `graphify update .` refreshes `graphify-out/`.

## Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Mixed string/number `Age` documents in Atlas break `GET /biodatas` range filtering | High | Use `$convert` with `onError: null` inside `$expr` for reads and coerce `Age` to `number` on `POST`/`PUT /biodatas`; verify query shape with unit tests. |
| Client fires queries with `"undefined"` params before auth/data settles | High | Explicitly handle `"undefined"` in `GET /biodatas`, `GET /biodata-details/:id`, `GET /users/premium/:email`, and `GET /contact-request` without returning 400 errors. |
| Duplicate checks break `.then()` toast logic in `BiodataDetails.jsx` and `ViewBiodata.jsx` | High | Preserve HTTP `200` with `{ message, status: 403 }` on duplicate `/favorites-biodata` and `/biodatas/admin/premium-request`, locked by contract tests. |
| TypeScript 7.x conflicts with `typescript-eslint` peer range | Med | Pin TypeScript to `^5.9.3` (within `>=4.8.4 <6.1.0` peer range). |
| Zod v4 API differences (`.flatten()` deprecation, coercion) | Med | Ground schemas in verified Zod `4.6.7` docs (`z.flattenError`, `z.coerce`, `safeParse`). |
| Vercel serverless cold starts hit routes before MongoDB connects | High | Gate route execution behind cached `ensureDbReady()` promise in `src/index.ts`. |

## Open Questions

None.
