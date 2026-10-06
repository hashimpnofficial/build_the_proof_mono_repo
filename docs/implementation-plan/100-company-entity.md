# Ticket 100 — Company Entity & Slug

**Complexity:** S · **Order:** 8 · **Dependencies:** `001`, `002`, `003`, `006`

---

## Objective

Create the `Company` entity as a first-class organisation, distinct from a user. Unblocks the entire Company Management branch. Feature spec: [`../features/company/01-company-organisation.md`](../features/company/01-company-organisation.md).

**Entirely greenfield** — the old system had no `Company` type or collection anywhere; a "company" was a single `profiles` row with `role: "company"`.

## Scope

**In:** `companies` table, create/read/update/delete endpoints, slug generation and freeze rule, the creator-becomes-`OWNER` side effect (which needs `company_members` to exist — coordinate with `002`/`103` on table ordering, see notes below).

**Out:** branding/career page fields beyond bare columns (`101`), offices (`102`), team management beyond the initial owner row (`103`), verification (`105`).

## Dependencies

`001` (creator must be authenticated), `002` (RBAC middleware, and the `company_members` table it references), `003` (validation), `006` (audit on create).

## Backend tasks

1. `modules/company/` — full seven-file structure.
2. `POST /companies`: in one transaction — create the company at `verificationStatus = UNVERIFIED`, generate+reserve a unique `slug`, create the `CompanyMember(role: OWNER)` row, promote the creator's platform role from `BUILDER` to `COMPANY_USER` if applicable (leave `MENTOR`/`PARTNER`/`ADMIN` untouched), write the audit entry.
3. Slug generation follows the retry-on-`P2002` pattern from [`../architecture/technical-design.md`](../architecture/technical-design.md) §6 — never a pre-check.
4. `PATCH /companies/:id`: slug follows `displayName` **until** the company has published its first opportunity, then freezes (`409 COMPANY_SLUG_IMMUTABLE`). This freeze check can't be fully implemented until `110`/`111` exist — implement the column and the guard now, wire the actual "has published" check when `111` lands (coordinate).
5. `DELETE /companies/:id`: `OWNER` only, refused while any opportunity has a non-terminal application (`409 COMPANY_HAS_ACTIVE_APPLICATIONS`) — this check is a no-op until `120`/`121` exist; implement the guard shape now, it becomes meaningful once applications exist.

## Database tasks

Migration `11_company_core` per [`../database/migrations.md`](../database/migrations.md) §2 — `companies` table with `VerificationStatus`, `CompanySizeBand`, `Industry` enums per [`../database/schema.prisma`](../database/schema.prisma). If `company_members` was not already created by `002`, create it here instead (whichever ticket lands first owns the table; document which in the PR).

## API tasks

`POST /companies`, `GET /companies`, `GET /companies/:id`, `PATCH /companies/:id`, `DELETE /companies/:id` — full contracts in [`../api/company.md`](../api/company.md) §1.

## Validation rules

VR-55 through VR-66 from [`../validation-rules.md`](../validation-rules.md): `legalName` 2–200, `displayName` 2–120, `description` ≤ 4000 (Markdown, no HTML), `industry`/`sizeBand` enums, `website` https-only, `foundedYear` 1800…current.

## Acceptance criteria

AC-1, AC-8 from [`../features/company/01-company-organisation.md`](../features/company/01-company-organisation.md), plus:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | an authenticated `BUILDER` | creates a company | the company exists at `UNVERIFIED`; they are its sole `OWNER`; their platform role is now `COMPANY_USER` |
| AC-2 | a `MENTOR` | creates a company | the company exists; their platform role remains `MENTOR` — not silently changed |
| AC-3 | two simultaneous requests to create companies with the same `displayName` | both submitted | both succeed with distinct, suffixed slugs |
| AC-4 | a company with a legal name but no display name | creation attempted | `422` |
| AC-5 | a company | `foundedYear: 1750` submitted | `422` |

## Notes for the implementer

Coordinate table-creation order with whoever implements `002` and `103` — `company_members` is referenced by all three tickets. The cleanest split: `002` defines the Prisma model (needed for its membership-loading query type), `100` is the first ticket to actually populate a row into it (the `OWNER` on creation), `103` builds out invite/remove/transfer on top of the same table. Do not create three competing migrations for one table.
