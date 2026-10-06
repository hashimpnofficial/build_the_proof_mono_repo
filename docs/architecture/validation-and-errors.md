# Validation and Error Handling

The system being replaced had **no validation library at all** — `formRef.current.reportValidity()` was the entire strategy, list fields were naive comma-splits, and errors surfaced as raw strings. Everything here is new.

---

## 1. Validation strategy

Validation happens at exactly two levels, and they answer different questions.

| Level | Question | Where | Failure |
|---|---|---|---|
| **Schema** | Is this request *well-formed*? | `validate` middleware, zod | `422 VALIDATION_FAILED` with a field map |
| **Business** | Is this request *allowed right now*? | service | `409` (wrong state) or `422` (failed precondition) |

"Title must be 5–160 characters" is schema. "You already have 6 featured proofs" is business — it depends on data the schema cannot see.

Authorization is a third, separate concern handled before both. See [`authorization.md`](authorization.md).

### 1.1 The `validate` middleware

```ts
export const validate = (schemas: { params?: ZodSchema; query?: ZodSchema; body?: ZodSchema }) =>
  (req: Request, _res: Response, next: NextFunction) => {
    const fieldErrors: Record<string, string[]> = {};

    for (const source of ['params', 'query', 'body'] as const) {
      const schema = schemas[source];
      if (!schema) continue;
      const result = schema.safeParse(req[source]);
      if (result.success) {
        req[source] = result.data;                      // parsed, typed, stripped
      } else {
        for (const issue of result.error.issues) {
          const path = [source === 'body' ? null : source, ...issue.path]
            .filter(Boolean).join('.');
          (fieldErrors[path] ??= []).push(issue.message);
        }
      }
    }

    if (Object.keys(fieldErrors).length) {
      return next(new ValidationError('VALIDATION_FAILED', { fieldErrors }));
    }
    next();
  };
```

Two properties worth naming:

- **All three sources are parsed before failing**, so one round trip reports every problem rather than the first.
- **`req.body` is replaced by the parsed value.** Downstream code receives typed, coerced, stripped data — unknown keys are already gone, `"5"` is already `5`.

### 1.2 `.strict()` on every body schema

```ts
export const createProofBody = z.object({ /* … */ }).strict();
```

An unknown key is a `422` naming the key, not a silent drop. A client sending `{ tittle: "..." }` gets told; a client sending `{ status: "VERIFIED" }` gets told, loudly, rather than having it ignored and wondering why nothing happened.

Query schemas use `.strict()` too, so a typo'd filter fails instead of silently returning unfiltered data.

### 1.3 Coercion

Query parameters arrive as strings. Coercion is in the schema, never in the handler:

```ts
export const listProofsQuery = z.object({
  status:   z.nativeEnum(ProofStatus).optional(),
  skillId:  z.string().uuid().optional(),
  limit:    z.coerce.number().int().min(1).max(100).default(20),
  cursor:   z.string().base64url().optional(),
  sort:     z.enum(['createdAt', 'updatedAt', 'views']).default('createdAt'),
  order:    z.enum(['asc', 'desc']).default('desc'),
}).strict();
```

`limit` and `sort` therefore have defaults, bounds and a fixed allowlist in one place — which is also how SQL injection through a sort column is made structurally impossible.

### 1.4 Shared primitives

```ts
// lib/validators.ts
export const uuid       = z.string().uuid();
export const httpsUrl   = z.string().url().startsWith('https://').max(500);
export const slug       = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80);
export const email      = z.string().email().max(254).toLowerCase().trim();
export const password   = z.string().min(12).max(128);
export const shortText  = (max: number) => z.string().trim().min(1).max(max);
export const longText   = (max: number) => z.string().trim().max(max);
export const isoDate    = z.coerce.date();
export const futureDate = isoDate.refine((d) => d > new Date(), 'must be in the future');
export const hexColor   = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const countryCode= z.string().length(2).toUpperCase();
```

`httpsUrl` is used for every user-supplied URL. It rejects `http:`, `javascript:`, `data:` and `file:` — the last three being the ones that matter, since evidence links are rendered as anchors on public pages.

`.trim()` runs before length checks, so `"   "` fails `min(1)` rather than passing as three characters.

### 1.5 Text is never HTML

Long-form fields are stored as plain text and rendered as Markdown by clients. HTML is **rejected at the boundary**, not sanitized after storage:

```ts
const noHtml = (s: string) => !/<[a-z][\s\S]*>/i.test(s);
export const markdownText = (max: number) =>
  z.string().trim().max(max).refine(noHtml, 'HTML is not permitted; use Markdown');
```

Rejecting is safer than sanitizing: a sanitizer that is out of date silently starts letting things through, whereas a rejection that is too strict produces a visible, reportable error.

---

## 2. Error hierarchy

```ts
// lib/errors.ts
export abstract class AppError extends Error {
  abstract readonly status: number;
  constructor(readonly code: string, readonly details?: Record<string, unknown>) {
    super(code);
    this.name = new.target.name;
  }
}

export class ValidationError   extends AppError { readonly status = 422; }
export class UnauthenticatedError extends AppError { readonly status = 401; }
export class ForbiddenError    extends AppError { readonly status = 403; }
export class NotFoundError     extends AppError { readonly status = 404; }
export class ConflictError     extends AppError { readonly status = 409; }
export class GoneError         extends AppError { readonly status = 410; }
export class PayloadTooLargeError extends AppError { readonly status = 413; }
export class RateLimitError    extends AppError { readonly status = 429; }
export class ServiceUnavailableError extends AppError { readonly status = 503; }
```

`code` is a stable machine identifier. `message` is never used for client display — the client maps `code` to its own copy, which is what makes the API translatable and refactor-safe.

---

## 3. Response envelope

### Success

```json
{ "data": { "id": "…", "title": "…" } }
```

```json
{
  "data": [ { "id": "…" }, { "id": "…" } ],
  "meta": { "nextCursor": "eyJ…", "hasMore": true }
}
```

`data` is always present on a 2xx. It is an object for a single resource and an array for a collection — never sometimes one and sometimes the other for the same endpoint. `204 No Content` has no body.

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

`requestId` is on **every** error response and in every log line, so a user-reported failure is one grep away from its stack trace.

### Validation error

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The request contains invalid fields.",
    "details": {
      "fieldErrors": {
        "title": ["String must contain at least 5 character(s)"],
        "skills": ["At least one skill is required"],
        "query.limit": ["Number must be less than or equal to 100"]
      }
    },
    "requestId": "01JBQ8X7K2M4N6P8R0T2V4W6Y8"
  }
}
```

Field paths are dotted and include the source prefix for `params` and `query`. Body fields have no prefix — the common case stays short.

---

## 4. The error handler

The only place in the codebase where an error becomes a response.

```ts
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const requestId = getRequestId();

  if (err instanceof AppError) {
    req.log.info({ code: err.code, status: err.status, details: err.details }, 'handled error');
    return res.status(err.status).json({
      error: { code: err.code, message: messageFor(err.code), details: err.details, requestId },
    });
  }

  if (isPrismaKnownError(err)) {
    const mapped = mapPrismaError(err);                       // see §5
    if (mapped) {
      req.log.info({ code: mapped.code }, 'mapped database error');
      return res.status(mapped.status).json({
        error: { code: mapped.code, message: messageFor(mapped.code), details: mapped.details, requestId },
      });
    }
  }

  req.log.error({ err }, 'unhandled error');                  // full stack, server-side only
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
      requestId,
    },
  });
}
```

**A 500 body never contains a stack trace, an exception message, or a SQL fragment**, in any environment. The stack goes to the log; the client gets a `requestId`.

---

## 5. Prisma error mapping

Constraints are load-bearing in this design — uniqueness, capacity and the single-owner rule are all enforced by the database rather than by check-then-act. That means Prisma errors are expected control flow, not surprises.

| Prisma code | Meaning | Mapped to |
|---|---|---|
| `P2002` | unique constraint violated | `409` with a code derived from the constraint name |
| `P2003` | foreign key violated | `422 REFERENCED_ENTITY_NOT_FOUND` |
| `P2025` | record not found for update/delete | `404 NOT_FOUND` |
| `P2034` | transaction write conflict / deadlock | `409 CONCURRENT_MODIFICATION` — retryable |

Constraint names are mapped explicitly, so the client gets a meaningful code rather than a generic conflict:

```ts
const CONSTRAINT_CODES: Record<string, string> = {
  'applications_opportunity_id_builder_id_key':  'APPLICATION_ALREADY_EXISTS',
  'company_members_company_id_user_id_key':      'MEMBER_ALREADY_EXISTS',
  'company_members_single_owner_idx':            'COMPANY_OWNER_CONFLICT',
  'proofs_slug_key':                             'PROOF_SLUG_TAKEN',
  'companies_slug_key':                          'COMPANY_SLUG_TAKEN',
  'users_email_key':                             'EMAIL_ALREADY_REGISTERED',
  'builder_profiles_username_key':               'USERNAME_TAKEN',
  'proof_saves_proof_id_user_id_key':            'ALREADY_SAVED',
  'company_offices_single_primary_idx':          'PRIMARY_OFFICE_CONFLICT',
};
```

An unmapped constraint falls back to `409 CONSTRAINT_VIOLATION` and logs the constraint name at `warn`, so the gap shows up in monitoring rather than staying invisible.

---

## 6. Status code semantics

| Code | Used when | Not used for |
|---|---|---|
| `200` | successful read or update | creation |
| `201` | resource created; `Location` header set | anything not creating a resource |
| `204` | successful action with nothing to return (unfeature, save, delete) | anything returning data |
| `400` | malformed JSON or an undecodable cursor | field validation — that is `422` |
| `401` | missing, invalid or expired credentials | insufficient permission — that is `403` |
| `403` | authenticated, entitled to know it exists, lacks permission | private resources — that is `404` |
| `404` | not found, **or** private and the caller is not entitled to know it exists | — |
| `409` | right permission, wrong resource state | field validation |
| `410` | consumed or expired token | a token that never existed — that is `404` |
| `413` | body over the limit | — |
| `422` | schema validation failed, or a business precondition failed | wrong state — that is `409` |
| `429` | rate limit exceeded; `Retry-After` set | — |
| `500` | unexpected | anything anticipated |
| `503` | a dependency is unavailable | — |

### `409` versus `422`

The distinction is consistent and worth internalising:

- **`409`** — the request is well-formed and the actor is permitted, but the resource is in the wrong state. *Retrying the identical request later might work.* Publishing an already-published opportunity; submitting a verified proof.
- **`422`** — the request is well-formed and the actor is permitted and the state is right, but a precondition is unmet. *Retrying the identical request will fail identically until something changes.* Submitting a proof with no evidence; featuring a 7th proof.

### `403` versus `404`

`404` for anything the caller is not entitled to know exists — drafts, unverified companies, other people's private profiles. A `403` there would confirm existence.

`403` only when existence is already established for that caller: a `VIEWER` attempting a write inside their own company already knows the company exists.

---

## 7. Error code registry

Every code the API can emit. Clients may switch on these.

### Generic

| Code | Status |
|---|---|
| `VALIDATION_FAILED` | 422 |
| `MALFORMED_JSON` | 400 |
| `INVALID_CURSOR` | 400 |
| `UNAUTHENTICATED` | 401 |
| `TOKEN_EXPIRED` | 401 |
| `FORBIDDEN` | 403 |
| `NOT_FOUND` | 404 |
| `RATE_LIMITED` | 429 |
| `INTERNAL_ERROR` | 500 |
| `CONCURRENT_MODIFICATION` | 409 |
| `SERVICE_UNAVAILABLE` | 503 |

### Auth

| Code | Status |
|---|---|
| `EMAIL_ALREADY_REGISTERED` | 409 |
| `INVALID_CREDENTIALS` | 401 |
| `REFRESH_TOKEN_INVALID` | 401 |
| `REFRESH_TOKEN_REUSED` | 401 |
| `ACCOUNT_SUSPENDED` | 403 |
| `PASSWORD_TOO_WEAK` | 422 |

### Files

| Code | Status |
|---|---|
| `FILE_TYPE_NOT_ALLOWED` | 422 |
| `FILE_TOO_LARGE` | 413 |
| `PROOF_STORAGE_QUOTA_EXCEEDED` | 422 |
| `UPLOAD_NOT_COMPLETED` | 409 |
| `FILE_CONTENT_MISMATCH` | 422 |

### Proof

| Code | Status |
|---|---|
| `PROOF_NOT_FOUND` | 404 |
| `PROOF_FORBIDDEN` | 403 |
| `PROOF_NOT_EDITABLE` | 409 |
| `PROOF_INVALID_TRANSITION` | 409 |
| `PROOF_TRANSITION_BLOCKED` | 422 |
| `PROOF_ALREADY_CLAIMED` | 409 |
| `PROOF_NOT_CLAIMED_BY_YOU` | 403 |
| `PROOF_DELETE_NOT_ALLOWED` | 409 |
| `PROOF_FEATURED_LIMIT_REACHED` | 422 |
| `PROOF_EVIDENCE_LIMIT_REACHED` | 422 |
| `PROOF_SLUG_TAKEN` | 409 |
| `REVIEW_REASON_REQUIRED` | 422 |
| `ALREADY_SAVED` | 409 |

### Builder profile

| Code | Status |
|---|---|
| `PROFILE_NOT_FOUND` | 404 |
| `USERNAME_TAKEN` | 409 |
| `USERNAME_IMMUTABLE` | 409 |
| `RESUME_NOT_FOUND` | 404 |

### Company

| Code | Status |
|---|---|
| `COMPANY_NOT_FOUND` | 404 |
| `COMPANY_FORBIDDEN` | 403 |
| `COMPANY_SLUG_TAKEN` | 409 |
| `COMPANY_SLUG_IMMUTABLE` | 409 |
| `COMPANY_NOT_VERIFIED` | 409 |
| `COMPANY_SUSPENDED` | 403 |
| `COMPANY_VERIFICATION_NOT_SUBMITTABLE` | 409 |
| `COMPANY_VERIFICATION_INCOMPLETE` | 422 |
| `VERIFICATION_REASON_REQUIRED` | 422 |
| `MEMBER_ALREADY_EXISTS` | 409 |
| `MEMBER_NOT_FOUND` | 404 |
| `COMPANY_OWNER_CONFLICT` | 409 |
| `LAST_OWNER_CANNOT_BE_REMOVED` | 409 |
| `CANNOT_GRANT_OWNER` | 403 |
| `INVITE_NOT_FOUND` | 404 |
| `INVITE_EXPIRED` | 410 |
| `INVITE_ALREADY_ACCEPTED` | 410 |
| `INVITE_EMAIL_MISMATCH` | 403 |
| `PRIMARY_OFFICE_CONFLICT` | 409 |
| `OFFICE_IN_USE` | 409 |

### Opportunity

| Code | Status |
|---|---|
| `OPPORTUNITY_NOT_FOUND` | 404 |
| `OPPORTUNITY_FORBIDDEN` | 403 |
| `OPPORTUNITY_INVALID_TRANSITION` | 409 |
| `OPPORTUNITY_INCOMPLETE` | 422 |
| `OPPORTUNITY_FIELD_FROZEN` | 409 |
| `OPPORTUNITY_DEADLINE_PASSED` | 422 |
| `OFFICE_REQUIRED_FOR_WORK_MODE` | 422 |
| `COMPENSATION_RANGE_INVALID` | 422 |

### Application

| Code | Status |
|---|---|
| `APPLICATION_NOT_FOUND` | 404 |
| `APPLICATION_FORBIDDEN` | 403 |
| `APPLICATION_ALREADY_EXISTS` | 409 |
| `APPLICATION_CLOSED` | 409 |
| `APPLICATION_INVALID_TRANSITION` | 409 |
| `APPLICATION_TERMINAL` | 409 |
| `APPLICATION_BACKWARD_STEP_INVALID` | 409 |
| `STAGE_NOTE_REQUIRED` | 422 |
| `REJECTION_REASON_REQUIRED` | 422 |
| `CANNOT_APPLY_TO_OWN_COMPANY` | 403 |
| `PROOF_NOT_ATTACHABLE` | 422 |
| `PROOF_NOT_OWNED_BY_APPLICANT` | 403 |
| `PROOF_ATTACHMENT_LIMIT_REACHED` | 422 |
| `PROOF_ATTACHMENTS_FROZEN` | 409 |

---

## 8. Rate limits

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

`429` responses carry `Retry-After` and `X-RateLimit-{Limit,Remaining,Reset}`.

Login is keyed on **IP *and* email together**, so a distributed attempt against one account is throttled even from many addresses, and a shared office IP does not lock out everyone. A failed login returns `INVALID_CREDENTIALS` whether or not the email exists — an account-existence oracle in the error message defeats the point of the limit.

---

## 9. Testing

| What | How |
|---|---|
| Every schema | valid case, each invalid case, and an unknown-key case (proving `.strict()`) |
| Every error code | at least one integration test that provokes it |
| The 409/422 boundary | wrong-state and unmet-precondition tests for every state machine transition |
| The 403/404 boundary | private resource, wrong actor, asserted as `404` not `403` |
| Envelope shape | one test per endpoint family asserting the exact top-level keys |
| No leakage | a `500` response body asserted to contain only `code`, `message` and `requestId` |
