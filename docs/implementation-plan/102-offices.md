# Ticket 102 — Offices

**Complexity:** S · **Order:** 12 · **Dependencies:** `100`

---

## Objective

Physical office locations for a company, with a single-primary-office invariant. Feature spec: [`../features/company/01-company-organisation.md`](../features/company/01-company-organisation.md) "Offices".

## Scope

**In:** `company_offices` table, CRUD endpoints, the primary-office demotion-on-set behaviour, the referenced-by-opportunity delete guard (guard shape now; becomes meaningful once `110` exists).

**Out:** office-level opportunity quotas or analytics.

## Dependencies

`100` (company must exist).

## Backend tasks

1. `modules/company/` extension — offices as a sub-resource, not a separate module (small enough to live alongside `company.service.ts` or a co-located `company-office.*` file set per team preference; either is fine as long as it stays under `modules/company/`).
2. `POST /companies/:id/offices` with `isPrimary: true`: demotes the existing primary **in the same transaction** as creating the new one — the endpoint must stay usable when a second office is added, not error out because "there's already a primary."
3. `DELETE /companies/:id/offices/:officeId`: `409 OFFICE_IN_USE` with `details.opportunityCount` if any opportunity references it (`officeId` FK is `Restrict` at the DB level — this is the defensive service-layer message wrapping that constraint violation into a clean error rather than a raw `P2003`).

## Database tasks

Migration `12_company_offices` per [`../database/migrations.md`](../database/migrations.md) §2:

- `company_offices` (label, addressLine1/2, city, region, postalCode, country ISO-alpha2, isPrimary)
- Raw SQL (§4.1): `CREATE UNIQUE INDEX company_offices_single_primary_idx ON company_offices (company_id) WHERE is_primary = true;`

## API tasks

`GET /companies/:id/offices`, `POST /companies/:id/offices`, `PATCH /companies/:id/offices/:officeId`, `DELETE /companies/:id/offices/:officeId` — [`../api/company.md`](../api/company.md) §3.

## Validation rules

VR-67 through VR-74: label required 1–120, addressLine1 required 1–200, city required 1–120, country required ISO alpha-2, max 50 offices per company.

## Acceptance criteria

AC-6, AC-7 from [`../features/company/01-company-organisation.md`](../features/company/01-company-organisation.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a company with one office marked primary | a second office created with `isPrimary: true` | the first is demoted, in the same transaction — the partial unique index never observes two primaries even under a race |
| AC-2 | an office referenced by an opportunity (once `110` exists) | deletion attempted | `409 OFFICE_IN_USE` with the referencing count |
| AC-3 | a company with 50 offices | a 51st is created | `422` |
| AC-4 | an office with `country: "India"` (not ISO code) | submitted | `422` |

## Notes for the implementer

The partial unique index is the actual guarantee here, not the application-level demotion logic — write a concurrency test (two simultaneous "set as primary" requests) to prove the index, not just the happy path.
