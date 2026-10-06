# API Conventions

Read this before any other file in `api/`. Everything here applies to every endpoint and is not repeated per-endpoint.

---

## 1. Base

```
https://api.buildtheproof.example/api/v1
```

The version is in the path. A breaking change means `/api/v2` running alongside `/api/v1`; existing clients are never broken by a deploy.

**Breaking** — removing or renaming a field, adding a required request field, narrowing an enum, changing a status code, changing an error code.
**Non-breaking** — adding an optional request field, adding a response field, adding an enum value to a field the client only reads, adding an endpoint.

Clients must ignore unknown response fields. Adding an enum value is non-breaking only for fields a client reads; for fields a client *writes*, it is a new capability, never a changed meaning.

---

## 2. Authentication

```http
Authorization: Bearer <access_token>
```

Access tokens are JWTs with a 15-minute TTL. Refresh tokens are opaque, rotate on every use, live 30 days, and are stored **hashed**. See [`auth.md`](auth.md).

Endpoints under `/public/*` accept an optional token. Sending one may enrich the response — a `COMPANY_ONLY` profile becomes visible to a company member — but is never required.

---

## 3. Content type

Requests and responses are `application/json; charset=utf-8`. Request bodies are limited to **1 MB**; file bytes never transit the API, they go direct to storage via a presigned URL. See [`files.md`](files.md).

---

## 4. Response envelope

### Single resource

```json
{ "data": { "id": "9f1c…", "title": "Inventory Forecasting Dashboard" } }
```

### Collection

```json
{
  "data": [ { "id": "9f1c…" }, { "id": "a72d…" } ],
  "meta": { "nextCursor": "MjAyNi0wOC0wMVQxMDowMDowMFp8OWYxYw", "hasMore": true }
}
```

`data` is always present on a 2xx, and is always an object for a single resource and an array for a collection — never sometimes one and sometimes the other for the same endpoint. `204 No Content` has no body.

### Error

```json
{
  "error": {
    "code": "PROOF_INVALID_TRANSITION",
    "message": "This proof cannot be submitted from its current state.",
    "details": { "from": "VERIFIED", "to": "SUBMITTED", "allowedFrom": ["DRAFT", "REVISION_REQUESTED"] },
    "requestId": "01JBQ8X7K2M4N6P8R0T2V4W6Y8"
  }
}
```

**Switch on `code`, never on `message`.** Messages are for logs and for developers; they change without notice and are not translated. `requestId` appears on every error and in every log line.

---

## 5. Pagination

Cursor-based on every list endpoint. Offset pagination is not offered: it degrades on large tables and produces duplicates and gaps when rows shift between requests.

| Parameter | Type | Default | Max |
|---|---|---:|---:|
| `limit` | integer | 20 | 100 |
| `cursor` | opaque base64url | — | — |

```http
GET /api/v1/proofs?limit=20
GET /api/v1/proofs?limit=20&cursor=MjAyNi0wOC0wMVQxMDowMDowMFp8OWYxYw
```

The cursor encodes `(sortValue, id)`. Every list sorts on a composite key ending in `id`, which guarantees a total order and therefore stable paging. Treat the cursor as opaque — its encoding is not part of the contract.

**List endpoints do not return a total count.** `COUNT(*)` over a large filtered table is the expensive part of the request, and a client showing "1–20 of 48,213" is almost never worth that cost. Where a count is genuinely required — pipeline stage counts — it is its own endpoint backed by a single grouped query.

`hasMore` tells the client whether to render a "next" control, which is what the count was usually being used for.

---

## 6. Filtering and sorting

Filters are query parameters, validated against an allowlist. **An unknown parameter is a `422`, not a silent ignore** — a typo'd filter returning unfiltered data is worse than an error.

```http
GET /api/v1/proofs?status=VERIFIED&skillId=3f2a…&sort=createdAt&order=desc
```

| Convention | Rule |
|---|---|
| Enum filters | exact match, uppercase, e.g. `status=VERIFIED` |
| Multi-value | repeat the key: `?status=VERIFIED&status=FEATURED` |
| Date ranges | `createdAfter` / `createdBefore`, ISO 8601 |
| Text search | `q`, minimum 2 characters, trigram matched |
| Booleans | `true` / `false` |
| `sort` | one of a fixed per-endpoint allowlist. Never a raw column name |
| `order` | `asc` / `desc`, default `desc` |

`sort` being an allowlisted enum rather than a passthrough is what makes injection through a sort column structurally impossible.

---

## 7. HTTP methods and status codes

| Method | Use | Success |
|---|---|---|
| `GET` | read | `200` |
| `POST` | create, or a named action | `201` / `200` / `204` |
| `PATCH` | partial update | `200` |
| `PUT` | full replacement (rare) | `200` |
| `DELETE` | remove | `204` |

| Code | Meaning |
|---|---|
| `200` | success with a body |
| `201` | created; `Location` header set |
| `204` | success, no body |
| `400` | malformed JSON, or an undecodable cursor |
| `401` | missing, invalid or expired credentials |
| `403` | authenticated, entitled to know it exists, lacks permission |
| `404` | not found, **or** private and the caller is not entitled to know it exists |
| `409` | right permission, wrong resource state |
| `410` | consumed or expired token |
| `413` | body too large |
| `422` | schema validation failed, or a business precondition failed |
| `429` | rate limited; `Retry-After` set |
| `500` | unexpected |
| `503` | dependency unavailable |

### The distinctions that matter

**`409` vs `422`** — `409` means the resource is in the wrong state, and *retrying the identical request later might work* (publishing an already-published opportunity). `422` means a precondition is unmet, and *retrying identically will fail identically until something changes* (submitting a proof with no evidence).

**`403` vs `404`** — `404` for anything the caller is not entitled to know exists: drafts, unverified companies, private profiles. A `403` there confirms existence. `403` only when existence is already established for that caller, such as a `VIEWER` attempting a write inside their own company.

---

## 8. Named actions

State transitions are `POST` to a named sub-resource, never `PATCH` with a status field:

```
POST /proofs/:id/submit
POST /proofs/:id/verify
POST /opportunities/:id/publish
POST /applications/:id/stage
```

**No endpoint anywhere accepts a status or stage as a writable field on the resource.** This is what makes the state machine enforceable: a transition has a name, a guard, an actor requirement, and an audit entry. `PATCH { "status": "VERIFIED" }` has none of those, and the old system's `submitProofForReview()` — which did no status check at all and could revert a verified proof — is exactly what that design produces.

---

## 9. Field conventions

| Convention | Example |
|---|---|
| `camelCase` in JSON, `snake_case` in the database | `verifiedAt` ⟷ `verified_at` |
| IDs are UUID v4 strings | `"9f1c8b2e-…"` |
| Timestamps are ISO 8601 UTC with `Z` | `"2026-08-06T10:30:00.000Z"` |
| Dates without a time are `YYYY-MM-DD` | `"2026-08-06"` |
| Enums are `SCREAMING_SNAKE_CASE` | `"REVISION_REQUESTED"` |
| Money is an integer in the currency's minor unit | `8999` = ₹89.99 |
| Currency is ISO 4217 | `"INR"` |
| Countries are ISO 3166-1 alpha-2 | `"IN"` |
| Absent optional values are `null`, never omitted | `"outcome": null` |
| Empty collections are `[]`, never `null` | `"skills": []` |

**Timestamps are real timestamps.** The system being replaced stored every date as a string in four incompatible formats — ISO, `"2 Jul 2026"`, `"Today"`, and `"May-Jun 2026 - 6 weeks"`. Nothing in this API emits a display-formatted date; formatting is the client's job.

`null` rather than omission for absent optionals means a client can distinguish "the server does not know this field" from "the value is empty" without inspecting the schema version.

---

## 10. Nested resources

Sub-resources appear under their parent when they have no independent identity:

```
GET   /companies/:companyId/members
POST  /companies/:companyId/opportunities
GET   /proofs/:proofId/files
```

Resources with independent identity are top-level, filtered by parent:

```
GET /opportunities?companyId=…
GET /applications?opportunityId=…
```

Nesting stops at two levels. `/companies/:a/opportunities/:b/applications/:c` becomes `/applications/:c`.

---

## 11. Partial updates

`PATCH` accepts any subset of the mutable fields. **Unknown fields are a `422`**, not a silent drop — every body schema is `.strict()`, so `{ "tittle": "…" }` is reported and `{ "status": "VERIFIED" }` is reported loudly rather than ignored.

Explicit `null` clears an optional field; omission leaves it unchanged.

```json
PATCH /proofs/9f1c…
{ "outcome": "Reduced blended CAC by 38%", "challenge": null }
```

— sets `outcome`, clears `challenge`, leaves everything else alone.

---

## 12. Idempotency

No `Idempotency-Key` header. Every non-idempotent operation has a natural key that makes it safe:

| Operation | Guarantee |
|---|---|
| Apply to an opportunity | unique `(opportunityId, builderId)` → replay returns `409` |
| Save a proof | unique `(proofId, userId)` → upsert, always `204` |
| Accept an invitation | token consumed in the transaction → replay returns `410` |
| Record a view | unique `(proofId, viewerHash, day)` → duplicate is a silent no-op |
| Attach a proof | unique `(applicationId, proofId)` |
| Complete an upload | `StorageObject.status` guards re-entry |

`GET`, `PUT`, `PATCH` and `DELETE` are idempotent by definition. A `DELETE` on an already-deleted resource returns `204`, not `404`.

---

## 13. Rate limits

| Scope | Window | Max | Key |
|---|---:|---:|---|
| Global | 60 s | 300 | IP |
| `POST /auth/login` | 15 min | 5 | IP + email |
| `POST /auth/register` | 60 min | 3 | IP |
| `POST /auth/refresh` | 60 s | 10 | user |
| Upload URL requests | 60 s | 20 | user |
| View recording | 60 s | 60 | IP |
| Invitations | 60 min | 50 | company |
| Public reads | 60 s | 600 | IP |

Every response carries `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset`. A `429` adds `Retry-After` in seconds.

Login is keyed on **IP and email together**, so a distributed attempt against one account is still throttled and a shared office IP does not lock out a whole floor.

---

## 14. CORS

Origins come from a configured allowlist — the six app origins. Credentials are not used: the token is sent in the `Authorization` header, not in a cookie, so `Access-Control-Allow-Credentials` stays false and CSRF does not apply.

Allowed methods: `GET, POST, PATCH, PUT, DELETE, OPTIONS`. Allowed headers: `Authorization, Content-Type`. Exposed: `X-RateLimit-*`, `Retry-After`, `Location`.

---

## 15. Endpoint index

| File | Endpoints | Covers |
|---|---:|---|
| [`auth.md`](auth.md) | 9 | registration, login, refresh, logout, password |
| [`proofs.md`](proofs.md) | 21 | proof CRUD, evidence, lifecycle, featured/archived, templates, analytics, public directory |
| [`builder-profile.md`](builder-profile.md) | 18 | profile, skills, experience, education, links, resume, privacy, public portfolio |
| [`company.md`](company.md) | 28 | company, branding, offices, members, invitations, verification, admin directory |
| [`opportunities.md`](opportunities.md) | 13 | opportunity CRUD, lifecycle, listing, public listing |
| [`applications.md`](applications.md) | 13 | apply, attach proofs, pipeline, company views, builder mirror |
| [`files.md`](files.md) | 2 | signed read URL, delete (the 6 per-resource presign/complete pairs are counted within their owning files above) |

**104 endpoints.**

---

## 16. Health

```
GET /health         → 200 { "status": "ok" }                        liveness, no dependencies
GET /health/ready   → 200 { "status": "ok", "checks": { … } }        readiness, checks Postgres + storage
                    → 503 when a dependency is down
```

Neither is under `/api/v1`, and neither requires authentication.
