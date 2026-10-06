# Backend Architecture Overview

**Stack:** TypeScript · Express.js 4 · PostgreSQL 15+ · Prisma 5 · Zod · Node 20 LTS
**Location:** `build-proof-repos/backend/`
**Shape:** modular monolith — one deployable, strict module boundaries

---

## 1. Why a modular monolith

Six frontend apps currently share one Firestore with all business logic in the browser. The immediate problem is not scale; it is that **there is no server**. A single Express service solves that with the least moving parts.

Modules are kept strictly separated — own folder, own routes, own service, own repository, own schemas — so that:

- a ticket touching `modules/company/` never needs to read `modules/proof/`;
- tickets can be implemented in parallel and in any order once their dependencies land;
- a module can be extracted into its own service later without untangling shared internals.

Cross-module access is **only** through a module's exported service interface, never through another module's repository or Prisma models directly. This is enforced by an ESLint `no-restricted-imports` rule, not by convention.

---

## 2. Folder layout

```
backend/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── src/
│   ├── server.ts                 # createServer(): builds the app, no side effects
│   ├── index.ts                  # entrypoint: config → server → listen → graceful shutdown
│   ├── config/
│   │   ├── env.ts                # zod-validated process.env, fails fast at boot
│   │   └── constants.ts          # limits, TTLs, page sizes — no magic numbers in modules
│   ├── lib/
│   │   ├── prisma.ts             # singleton PrismaClient
│   │   ├── logger.ts             # pino, request-scoped child loggers
│   │   ├── errors.ts             # AppError hierarchy + error codes
│   │   ├── result.ts             # typed service outcomes
│   │   ├── pagination.ts         # cursor encode/decode
│   │   ├── slug.ts               # slugify + collision-resistant uniqueness
│   │   └── storage/
│   │       ├── storage.service.ts    # StorageService interface
│   │       ├── s3.driver.ts
│   │       └── local.driver.ts       # dev only
│   ├── middleware/
│   │   ├── request-context.ts    # requestId, AsyncLocalStorage
│   │   ├── authenticate.ts       # verifies JWT → req.auth
│   │   ├── authorize.ts          # requireRole, requireCompanyRole, requireProofOwner
│   │   ├── validate.ts           # zod body/query/params
│   │   ├── rate-limit.ts
│   │   └── error-handler.ts      # terminal; the only place a response is shaped from an error
│   ├── modules/
│   │   ├── auth/
│   │   ├── user/
│   │   ├── skill/
│   │   ├── audit/
│   │   ├── file/
│   │   ├── company/
│   │   │   ├── company.routes.ts
│   │   │   ├── company.controller.ts
│   │   │   ├── company.service.ts
│   │   │   ├── company.repository.ts
│   │   │   ├── company.schema.ts        # zod: request + response shapes
│   │   │   ├── company.mapper.ts        # entity → DTO, incl. public projection
│   │   │   ├── company.policy.ts        # who may do what
│   │   │   └── __tests__/
│   │   ├── opportunity/
│   │   ├── application/
│   │   ├── proof/
│   │   ├── proof-template/
│   │   └── builder-profile/
│   └── routes.ts                 # mounts every module under /api/v1
└── tests/
    ├── integration/              # supertest against a real Postgres (testcontainers)
    └── fixtures/
```

Every module folder has the same seven files. If a module does not need one, the file is absent — never empty.

---

## 3. Layering

```
HTTP request
     │
     ▼
┌─────────────┐  Express router. Path, method, middleware chain. No logic.
│   routes    │
└─────────────┘
     │
     ▼
┌─────────────┐  Reads validated input off req, calls one service method,
│ controller  │  maps the result to a DTO, sets the status code. No business logic,
└─────────────┘  no Prisma, no try/catch — errors propagate to the handler.
     │
     ▼
┌─────────────┐  All business logic. Owns transactions. Enforces every rule and
│  service    │  guard. Returns domain entities or throws AppError. Framework-free:
└─────────────┘  never imports express, never sees req/res.
     │
     ▼
┌─────────────┐  All Prisma access. Returns entities. No business rules,
│ repository  │  no authorization, no throwing AppError.
└─────────────┘
     │
     ▼
┌─────────────┐
│   Prisma    │
└─────────────┘
```

**The rules that matter**

| Rule | Rationale |
|---|---|
| A controller never imports `PrismaClient` | Keeps data access auditable in one place per module |
| A service never imports `express` | Services are unit-testable without HTTP and reusable from jobs and scripts |
| A repository never throws `AppError` and never checks permissions | Repositories are dumb; a missing row returns `null`, and the service decides whether that is a `404` |
| A policy function is pure: `(actor, resource) → boolean` | Authorization is testable in isolation, and identical rules cannot drift between endpoints |
| A mapper is the only thing that shapes a response | Public projections are provably safe (see §7) |

---

## 4. Request lifecycle

```
1  request-context     assign requestId, bind a child logger, open AsyncLocalStorage
2  helmet + cors       security headers, origin allowlist from config
3  body parser         JSON, 1 MB limit (file bytes never transit the API — see §6)
4  rate-limit          global, then per-route where specified
5  authenticate        Bearer token → req.auth = { userId, role, memberships[] }
                       Absent or invalid → req.auth = null. Does not reject here.
6  authorize           requireAuth / requireRole / requireCompanyRole(:companyId) /
                       requireProofOwner(:proofId). Rejects with 401 or 403.
7  validate            zod parse of params, query, body. Rejects with 422 and a field map.
                       Replaces req.body with the parsed, typed, stripped value.
8  controller          → service → repository → Prisma
9  mapper              entity → DTO
10 response            status + { data } or { data, meta }
   ── on any throw ──▶ error-handler: AppError → its status; anything else → 500 + logged
```

Steps 5 and 6 are separate on purpose. Authentication answers *who is this*; authorization answers *may they*. Public endpoints run step 5 and skip step 6, which is how the same handler can serve both anonymous and authenticated callers with different projections.

`req.auth.memberships` is loaded once per request and carries `{ companyId, role }` for every company the user belongs to. `requireCompanyRole` reads it without a second query.

---

## 5. Module boundaries

| Module | Owns | Exposes to other modules |
|---|---|---|
| `auth` | credentials, tokens, sessions | `verifyAccessToken()` |
| `user` | `User`, platform role | `getUserById()`, `userExists()` |
| `skill` | `Skill`, `SkillCategory` | `validateSkillIds()` |
| `file` | `StorageObject`, presigned URLs | `createUpload()`, `getSignedUrl()`, `deleteObject()` |
| `audit` | `AuditLog` | `record(entry)` |
| `company` | `Company`, `CompanyMember`, `CompanyInvite`, `CompanyOffice`, `CompanyVerification` | `getCompanyForActor()`, `assertCanPublish()` |
| `opportunity` | `Opportunity`, `OpportunitySkill` | `getPublishedOpportunity()` |
| `application` | `Application`, `ApplicationStageEvent`, `ApplicationProof` | — |
| `proof` | `Proof`, `ProofFile`, `ProofStatusEvent`, `ProofReview`, `ProofMetric` | **`getAttachableProof(proofId, ownerId)`** |
| `proof-template` | `ProofTemplate` | — |
| `builder-profile` | `BuilderProfile`, experience, education, social links | `getPublicProfile()` |

### The one cross-module dependency

`application` → `proof`, via a single method:

```ts
// modules/proof/proof.service.ts
export interface AttachableProof {
  id: string; title: string; summary: string; slug: string; verifiedAt: Date;
}

/**
 * Returns the proof if it may be attached to an application by `ownerId`,
 * otherwise throws. The ONLY entry point the application module has into proofs.
 */
getAttachableProof(proofId: string, ownerId: string): Promise<AttachableProof>;
```

The application module never queries the `Proof` table. This keeps the seam one function wide and means the proof module can change its internals freely.

---

## 6. File handling — bytes never transit the API

```
1  client  POST /api/v1/proofs/:id/files/upload-url  { filename, mimeType, sizeBytes }
2  server  validates ownership, state, MIME allowlist, size caps and per-proof totals
           → creates a PENDING StorageObject with a server-generated key
           → returns a presigned PUT URL + the objectId
3  client  PUT <presigned url>  (direct to S3 — the API never sees the bytes)
4  client  POST /api/v1/proofs/:id/files/:objectId/complete
5  server  HEADs the object to confirm size and content type, verifies magic bytes,
           marks the StorageObject READY and links it to the proof
```

An object stuck at `PENDING` for more than an hour is swept by a scheduled job. This is why the API's JSON body limit can stay at 1 MB, and why a `.exe` renamed to `.pdf` is caught at step 5 rather than trusted at step 1.

---

## 7. Public projections are structural, not incidental

Every module with a public surface exports two mappers:

```ts
toDto(entity)        // authenticated, owner or authorized reader
toPublicDto(entity)  // anonymous or non-owner reader
```

`toPublicDto` builds a **new object with an explicit field list**. It never spreads the entity and never deletes keys. A field added to the Prisma model therefore cannot leak by default — it has to be added to the public mapper deliberately.

Each public mapper has a test that asserts the exact key set of its output. Adding a field to the model fails that test until someone decides, in a diff, whether it is public.

---

## 8. Transactions

Any operation that writes more than one row runs inside `prisma.$transaction`. The service owns the transaction; the repository accepts an optional `tx` client.

```ts
async transferOwnership(companyId: string, fromUserId: string, toUserId: string) {
  return this.prisma.$transaction(async (tx) => {
    await this.repo.setRole(companyId, toUserId, 'OWNER', tx);
    await this.repo.setRole(companyId, fromUserId, 'ADMIN', tx);
    await this.audit.record({ ... }, tx);
  });
}
```

Operations that must be transactional:

| Operation | Why |
|---|---|
| Transfer ownership | the single-`OWNER` index must never see two |
| Accept invitation | consume the token and create the membership atomically |
| Proof status transition | update the proof and append its `ProofStatusEvent` together |
| Reviewer decision | update the proof, write the `ProofReview`, append the event |
| Application stage change | update the stage and append the `ApplicationStageEvent` together |
| Create application | insert the application and its proof attachments together |
| Company verification decision | update the status and write the audit entry |

Read-modify-write on a counter is never done in application code. Counts are derived by query, or incremented with an atomic `{ increment: 1 }`.

---

## 9. Errors

Services throw; controllers do not catch. One terminal error handler turns an `AppError` into a response and anything else into a logged `500` with an opaque body.

Full hierarchy, code registry and status mapping: [`validation-and-errors.md`](validation-and-errors.md).

---

## 10. Configuration

`config/env.ts` parses `process.env` with zod at boot and **exits non-zero on any failure**. Nothing in the codebase reads `process.env` directly.

```
NODE_ENV                  development | test | production
PORT                      default 4000
DATABASE_URL              postgresql://…
JWT_ACCESS_SECRET         ≥ 32 chars
JWT_REFRESH_SECRET        ≥ 32 chars, must differ from the access secret
ACCESS_TOKEN_TTL          default 15m
REFRESH_TOKEN_TTL         default 30d
STORAGE_DRIVER            s3 | local
S3_ENDPOINT               (S3-compatible: AWS, MinIO, R2)
S3_REGION
S3_BUCKET
S3_ACCESS_KEY_ID
S3_SECRET_ACCESS_KEY
S3_FORCE_PATH_STYLE       default false; true for MinIO
CORS_ORIGINS              comma-separated allowlist
LOG_LEVEL                 default info
RATE_LIMIT_WINDOW_MS      default 60000
RATE_LIMIT_MAX            default 300
```

No Firebase variable survives. See ticket `302`.

---

## 11. Observability

- **Logging** — pino, JSON. Every log line carries `requestId`, and `userId` when authenticated. A redaction list covers `password`, `token`, `authorization`, `refreshToken`, `secret`.
- **Request log** — one line per request: method, path, status, duration, `requestId`.
- **Health** — `GET /health` (liveness, no dependencies) and `GET /health/ready` (checks Postgres and storage).
- **Audit** — every privileged or state-changing action writes an `AuditLog` row. Distinct from application logs: audit entries are durable, queryable domain records, not diagnostics.

---

## 12. Testing

| Layer | Tool | What it proves |
|---|---|---|
| Policy functions | Vitest, pure | every authorization rule, including the denial cases |
| Services | Vitest + in-memory repository fakes | business rules and state-machine guards |
| Repositories | Vitest + testcontainers Postgres | queries, constraints, indexes actually behave |
| HTTP | supertest + testcontainers | status codes, validation shapes, auth rejections |
| Public projections | snapshot of the exact key set | nothing private leaks |

Every ticket ships its own tests. There is no existing suite to regress against — see [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-13.

**Minimum bar per ticket:** every acceptance criterion in the ticket has a named test; every state-machine transition has both a success and a rejection test.

---

## 13. What this architecture deliberately does not do

| Not done | Why |
|---|---|
| Realtime / websockets / SSE | Phase 1 is request/response. The API is shaped so SSE can be added without re-modelling — see C-11 |
| Background job queue | Only two scheduled jobs exist (orphan-upload sweep, invitation expiry). `node-cron` in-process is sufficient until there is a third |
| Caching layer | Postgres with correct indexes covers the stated performance targets. Adding Redis before measuring would be guesswork |
| GraphQL | Six clients with distinct, well-known needs. REST with explicit projections is simpler to secure |
| Microservices | Two modules and no independent scaling pressure. Module boundaries preserve the option |
| Event bus | One cross-module call. A function is the right size |
