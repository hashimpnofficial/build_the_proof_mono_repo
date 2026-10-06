# Ticket 104 — Recruiter Permissions

**Complexity:** S · **Order:** 16 · **Dependencies:** `103`

---

## Objective

Implement the `company.policy.ts` predicates for every role beyond basic membership — specifically `RECRUITER` and `HIRING_MANAGER`, whose capabilities are exercised by later tickets (`110`–`123`) but whose *rules* belong here as the authorization layer for the company module. Authorization matrix: [`../architecture/authorization.md`](../architecture/authorization.md) §5.

## Scope

**In:** `company.policy.ts` — pure predicate functions for every action in the company authorization matrix; the ranked-role comparison; the `HIRING_MANAGER` resource-scoped exception.

**Out:** the endpoints these predicates guard (those ship with `110`–`123`); this ticket delivers the *policy layer* those tickets import and apply.

## Dependencies

`103` (roles and memberships must be assignable to test against).

## Backend tasks

1. `modules/company/company.policy.ts`:
   ```ts
   hasCompanyRole(actor, companyId, minRole): boolean          // linear rank check, ADMIN platform-role short-circuit
   canManageCompany(actor, companyId): boolean                  // ADMIN company-role floor
   canManageOpportunity(actor, opportunity): boolean            // RECRUITER floor, OR (HIRING_MANAGER AND named)
   canActOnApplication(actor, application): boolean             // same shape as canManageOpportunity, via the opportunity
   assertCanManageOpportunity(actor, opportunity): void         // throws ForbiddenError
   assertCanActOnApplication(actor, application): void
   ```
2. `HIRING_MANAGER` is deliberately **outside** the strict linear rank for opportunity/application actions — it ranks below `RECRUITER` in general capability but gains resource-scoped power specifically on opportunities where `hiringManagerId` matches. Implement this as an explicit `OR`, not by trying to make the rank comparison cover it.
3. Every predicate is pure: `(actor, resource) → boolean`. No I/O, no Prisma, no `async`.

## Database tasks

None — this ticket adds no schema.

## API tasks

None — no new endpoints. This ticket's output is imported by `110`–`123`'s route guards.

## Validation rules

N/A — authorization, not input validation.

## Acceptance criteria

The exhaustive matrix test from [`../architecture/authorization.md`](../architecture/authorization.md) §9:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | every `(role, isNamedHiringManager)` combination | `canManageOpportunity` is called | matches the table in `architecture/authorization.md` §4/§5 exactly — including every denial |
| AC-2 | a platform `ADMIN` with no company membership | any `canManage*` predicate | returns `true` — the short-circuit works uniformly |
| AC-3 | a `VIEWER` | any write-capable predicate | returns `false` |
| AC-4 | a `HIRING_MANAGER` named on opportunity A but not B | `canManageOpportunity` for each | `true` for A, `false` for B |

## Notes for the implementer

This ticket is easy to skip because it produces no visible endpoint, but `110`–`123` are only as correct as these predicates. Write the exhaustive table-driven test described in `architecture/authorization.md` §9 (every role × every action, denials included) — a permissive bug here is invisible until it's exploited, so only a denial test catches it.
