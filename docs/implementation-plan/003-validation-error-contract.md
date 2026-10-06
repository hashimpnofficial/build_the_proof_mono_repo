# Ticket 003 — Validation & Error Contract

**Complexity:** S · **Order:** 4 · **Dependencies:** `000`

---

## Objective

Build the zod-based validation middleware and the shared error response envelope every endpoint in every subsequent ticket uses. Full design: [`../architecture/validation-and-errors.md`](../architecture/validation-and-errors.md).

The old system had **no validation library in any of its six `package.json` files**. Validation was `formRef.current.reportValidity()` — native browser attributes only.

## Scope

**In:** the `validate` middleware, the shared zod primitives library, the response envelope helpers, the Prisma-error-to-HTTP mapping, rate limiting middleware.

**Out:** any endpoint-specific schema (those ship with their owning module).

## Dependencies

`000` (server skeleton, error handler).

## Backend tasks

1. `middleware/validate.ts` exactly as specified in [`../architecture/validation-and-errors.md`](../architecture/validation-and-errors.md) §1.1 — parses `params`/`query`/`body` against provided schemas, collects **all** field errors before responding (not just the first), replaces `req.<source>` with the parsed/typed/stripped value.
2. `lib/validators.ts` — every shared primitive from [`../validation-rules.md`](../validation-rules.md): `uuid`, `httpsUrl`, `slug`, `email`, `password`, `shortText(n)`, `longText(n)`, `markdownText(n)` (HTML-rejecting, not sanitizing), `isoDate`, `futureDate`, `hexColor`, `countryCode`, `currencyCode`, `positiveInt`.
3. `lib/response.ts` — `ok(data)`, `okList(data, meta)`, and the envelope shape enforcer.
4. Extend `middleware/error-handler.ts` (from `000`) with the Prisma error mapping table from [`../architecture/validation-and-errors.md`](../architecture/validation-and-errors.md) §5 — `P2002`→`409` (with the constraint-name-to-code map), `P2003`→`422`, `P2025`→`404`, `P2034`→`409`.
5. `middleware/rate-limit.ts` — configurable window/max/key-function, per [`../architecture/validation-and-errors.md`](../architecture/validation-and-errors.md) §8. Applied globally in `server.ts` from `000`; per-route limits are added by the owning ticket (e.g. login's 5/15min is `001`'s responsibility to apply, using this middleware).
6. The full error code registry from [`../architecture/validation-and-errors.md`](../architecture/validation-and-errors.md) §7 as TypeScript constants — every module references these, none invents its own ad-hoc code string.

## Database tasks

None.

## API tasks

None directly. Establishes the contract every subsequent endpoint follows.

## Validation rules

The primitives themselves; see [`../validation-rules.md`](../validation-rules.md) "Shared primitives" section.

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a request with 3 separate invalid fields across body and query | submitted | one `422` response listing **all three**, not just the first |
| AC-2 | a `.strict()` schema | a request with an unknown field | `422` naming the specific unknown key |
| AC-3 | a required string field | sent as `"   "` (whitespace only) | rejected — `.trim()` runs before `min()` |
| AC-4 | a markdown text field | sent containing `<script>alert(1)</script>` | rejected outright, not sanitized and stored |
| AC-5 | a Prisma unique-constraint violation on `users.email` | thrown by a repository | mapped to `409 EMAIL_ALREADY_REGISTERED`, not a raw 500 |
| AC-6 | a Prisma "record not found" on update | thrown by a repository | mapped to `404 NOT_FOUND` |
| AC-7 | any 500 response, in any environment | inspected | body contains only `code`, `message`, `requestId` — the stack trace goes to the log only |
| AC-8 | 301 requests in one minute from one IP against a rate-limited route | sent | the 301st gets `429` with `Retry-After` and `X-RateLimit-*` headers |

## Notes for the implementer

Every module's `*.schema.ts` imports from `lib/validators.ts` rather than redefining primitives inline — this is what keeps `password` meaning the same thing everywhere it's checked. If a new shared shape is needed later, it's added here, not duplicated per-module.
