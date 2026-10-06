# Ticket 002 — RBAC Middleware

**Complexity:** M · **Order:** 3 · **Dependencies:** `001`

---

## Objective

Build the authorization layer both modules run on: the `Actor` shape, company-membership loading, and the middleware/policy-function pattern every subsequent module uses. Full design: [`../architecture/authorization.md`](../architecture/authorization.md).

The old system had **no server-side authorization at all** — role gating was a client-side string compare, and the only real enforcement was 187 lines of Firestore rules with no `company` branch whatsoever. This ticket is where server-side authorization first exists.

## Scope

**In:** the `Actor` interface, membership loading, `requireAuth`/`requirePlatformRole`/`requireCompanyRole`/`requireProofOwner`/`requireSelf`/`optionalAuth` middleware, the policy-function pattern and its test harness.

**Out:** any module-specific policy (those ship with their owning module — e.g. `company.policy.ts` ships in `100`).

## Dependencies

`001` (users and roles must exist).

## Backend tasks

1. `middleware/authorize.ts` implementing every function in [`../architecture/authorization.md`](../architecture/authorization.md) §3.
2. Extend `authenticate` (from `001`) to load `memberships` in the same request cycle: one query, `SELECT company_id, role FROM company_members WHERE user_id = $1 AND status = 'ACTIVE'`. **Never embed memberships in the JWT** — revocation must be immediate, not deferred to the next token refresh.
3. `CompanyMember` table exists as of this ticket (empty until `103`) purely so this query has something to run against; `100`/`103` populate it.
4. `lib/policy.ts` — the ranked-role comparison helper (`RANK` map, `hasCompanyRole`) shared by every module's `*.policy.ts`.
5. `ADMIN` short-circuit: implemented in exactly one place (`requireCompanyRole` and `requireProofOwner` both check `actor.platformRole === 'ADMIN'` first) — greppable, auditable.
6. Error semantics: `401` for no/invalid token, `403` for wrong role, `404` for "not entitled to know it exists." This ticket establishes the pattern; individual endpoints apply it per [`../architecture/authorization.md`](../architecture/authorization.md) §7.

## Database tasks

Add `company_members` table to the schema now (fields per [`../database/schema.prisma`](../database/schema.prisma)) even though `103` is what populates it — `002`'s membership-loading query needs the table to exist. Coordinate with whoever picks up `100`/`103` to avoid a migration conflict; if `100` lands first, this ticket only adds the query, not the table.

## API tasks

None directly — this ticket has no routes of its own. It is consumed by every route in every subsequent ticket.

## Validation rules

N/A — this is authorization, not input validation (see [`../architecture/validation-and-errors.md`](../architecture/validation-and-errors.md) §1 for why the two are kept separate).

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | no `Authorization` header | a `requireAuth`-guarded route is called | `401 UNAUTHENTICATED` |
| AC-2 | a valid token, wrong platform role | a `requirePlatformRole('ADMIN')`-guarded route | `403 FORBIDDEN` |
| AC-3 | a user with no membership in company X | `requireCompanyRole('VIEWER')` on a company-X route | `403 COMPANY_FORBIDDEN` |
| AC-4 | a platform `ADMIN` with no company membership anywhere | any `requireCompanyRole`-guarded route | passes — the short-circuit works |
| AC-5 | a user removed from a company at 10:00 | they call a company route at 10:00:01 with their still-valid 15-min access token | `403` — membership is loaded fresh per request, not cached in the token |
| AC-6 | every cell in the authorization matrices in `architecture/authorization.md` §4 and §5 | a policy-function unit test | denials are tested as thoroughly as grants — every cell has a test |

## Notes for the implementer

This is infrastructure with no user-visible feature, same as `000`. Its entire value is that `100`+ and `200`+ can write `requireCompanyRole('RECRUITER')` and `requireProofOwner` from day one without re-deriving the pattern. Do not let any module invent its own ad-hoc permission check — if the pattern here doesn't fit a new case, extend the pattern, don't bypass it.
