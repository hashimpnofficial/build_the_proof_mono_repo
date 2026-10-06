# Ticket 000 — Backend Bootstrap

**Complexity:** S · **Order:** 1 · **Dependencies:** none

---

## Objective

Stand up the Express + TypeScript + Prisma skeleton described in [`../architecture/backend-overview.md`](../architecture/backend-overview.md), with nothing business-specific in it yet. Every subsequent ticket builds inside this skeleton.

## Scope

**In:** project scaffolding, config loading, the Express app factory, middleware chain skeleton (minus auth/authz, which are `001`/`002`), health endpoints, logging, error handler, Prisma client singleton, empty `schema.prisma` with just `generator`/`datasource`, test harness (testcontainers Postgres), CI pipeline skeleton.

**Out:** any domain model, any real route, any auth logic.

## Dependencies

None — this is the first ticket.

## Backend tasks

1. `npm init` at `backend/`, install the dependency set from [`../architecture/technical-design.md`](../architecture/technical-design.md) §12.
2. `tsconfig.json` exactly as specified in [`../architecture/technical-design.md`](../architecture/technical-design.md) §13 (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` all on).
3. `src/config/env.ts` — zod-parsed `process.env`, every variable from [`../architecture/backend-overview.md`](../architecture/backend-overview.md) §10, exits non-zero on any failure. No other file reads `process.env` directly.
4. `src/lib/logger.ts` — pino, JSON, redaction list (`password`, `token`, `authorization`, `refreshToken`, `secret`).
5. `src/lib/prisma.ts` — singleton `PrismaClient`, one instance per process.
6. `src/lib/errors.ts` — the full `AppError` hierarchy from [`../architecture/validation-and-errors.md`](../architecture/validation-and-errors.md) §2.
7. `src/middleware/request-context.ts` — `requestId` via `AsyncLocalStorage`, bound to the logger.
8. `src/middleware/error-handler.ts` — terminal handler per [`../architecture/validation-and-errors.md`](../architecture/validation-and-errors.md) §4. A 500 body contains only `code`, `message`, `requestId` — never a stack trace, in any environment.
9. `src/server.ts` — `createServer()`: helmet, cors (allowlist from config), JSON body parser (1 MB limit), request-context, then an empty `routes.ts` mount point, then the error handler last.
10. `src/index.ts` — loads config, calls `createServer()`, listens, and handles `SIGTERM`/`SIGINT` for graceful shutdown (drain connections, close the Prisma client).
11. `GET /health` (liveness, no dependencies) and `GET /health/ready` (checks Postgres via `SELECT 1`; returns `503` if unreachable).
12. `Dockerfile` and `docker-compose.yml` for local Postgres.

## Database tasks

1. `prisma/schema.prisma` with only `generator client { provider = "prisma-client-js" }` and `datasource db { provider = "postgresql", url = env("DATABASE_URL") }`.
2. Confirm `npx prisma validate` and `npx prisma format` both succeed against this empty schema.
3. `prisma/seed.ts` stub — an empty, idempotent entrypoint that later tickets extend (never overwrite wholesale).

## API tasks

None — no domain routes yet. `/health` and `/health/ready` only, and neither is under `/api/v1`.

## Validation rules

None yet — `middleware/validate.ts` is scaffolded per [`../architecture/validation-and-errors.md`](../architecture/validation-and-errors.md) §1.1 but has no schemas to run.

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a missing `DATABASE_URL` | the process starts | it exits non-zero with a clear message naming the missing variable, before attempting to bind a port |
| AC-2 | the server running, Postgres reachable | `GET /health` | `200 { "status": "ok" }` |
| AC-3 | the server running, Postgres reachable | `GET /health/ready` | `200`, includes a `postgres: ok` check |
| AC-4 | Postgres unreachable | `GET /health/ready` | `503` |
| AC-5 | any unhandled exception thrown inside a route | a request triggers it | the response is `500` with only `code`, `message`, `requestId` — no stack trace in the body, in a build with `NODE_ENV=production` |
| AC-6 | the process receives `SIGTERM` | mid-request | in-flight requests complete, new connections are refused, then the process exits 0 |
| AC-7 | the empty schema | `npx prisma validate` | passes |
| AC-8 | CI pipeline | any push | `tsc --noEmit`, `eslint`, and the (currently empty) test suite all run and pass |

## Notes for the implementer

This ticket produces no visible feature. Its entire value is that ticket `001` can start writing real code on day one instead of solving infrastructure first. Do not add any route beyond `/health*` — every other ticket owns its own routes.
