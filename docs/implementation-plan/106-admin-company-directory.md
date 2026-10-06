# Ticket 106 — Admin Company Directory

**Complexity:** S · **Order:** 20 · **Dependencies:** `105`

---

## Objective

The platform-admin-facing list of every company, filterable by verification status and suspension — the minimum surface an admin needs to action the verification queue. Feature spec: [`../features/company/03-verification-and-admin.md`](../features/company/03-verification-and-admin.md) "Admin directory".

## Scope

**In:** `GET /admin/companies` with filters, search, and per-row derived counts.

**Out:** company analytics/reports beyond raw counts (out of scope per the module boundary — see [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-03).

## Dependencies

`105` (verification statuses must be meaningful to filter on).

## Backend tasks

1. `GET /admin/companies` — platform `ADMIN` only. Filters: `verificationStatus` (repeatable), `isSuspended`, `industry`, `q` (trigram over `displayName`+`legalName`), `sort` (`createdAt`/`displayName`/`verifiedAt`).
2. Each row includes derived counts — `members`, `opportunities`, `publishedOpportunities`, `applications` — computed via efficient joins/subqueries, not N+1 per-row lookups. `opportunities`/`applications` counts will read as `0` until `110`+/`120`+ land; implement the join now so it's correct once those tables have data.
3. This one endpoint serves **both** v2 Super Admin pages: *All Companies* (no filter) and *Pending / Verified* (`?verificationStatus=`) — do not build separate endpoints per filter combination.

## Database tasks

None new — relies on indexes already in place from `100` (`(verificationStatus, createdAt DESC)`, `(isSuspended)`) and the trigram index `companies_display_name_trgm_idx` from migrations §4.4.

## API tasks

`GET /admin/companies` — full contract in [`../api/company.md`](../api/company.md) §7.

## Validation rules

Standard list-query validation (VR-124–131): `limit`/`cursor`/`sort` allowlisted, unknown params rejected.

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | companies at every verification status | `GET /admin/companies?verificationStatus=PENDING` | only pending companies, each with derived counts |
| AC-2 | the same endpoint | called by a non-admin | `403` |
| AC-3 | a query with `q=orbit` | called | trigram-matches "Orbit Commerce" even against a typo-adjacent input |
| AC-4 | the endpoint | called with an unrecognized filter parameter | `422`, not silently ignored |
| AC-5 | 500 companies | paginated at `limit=20` | consistent cursor-based paging, no duplicates across pages |

## Notes for the implementer

Keep this endpoint's row shape stable — it's the one place an admin triages the entire verification queue, so avoid a second "quick approve" endpoint elsewhere; the approve/reject actions from `105` are the only mutation path, this ticket is read-only.
