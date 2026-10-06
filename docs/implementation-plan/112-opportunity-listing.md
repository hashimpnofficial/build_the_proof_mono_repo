# Ticket 112 — Opportunity Types, Filters & Public Listing

**Complexity:** S · **Order:** 28 · **Dependencies:** `111`

---

## Objective

The one filterable list that replaces nine separate role-type pages, plus the public job board. Feature spec: [`../features/company/04-opportunity-management.md`](../features/company/04-opportunity-management.md) "One list, ten types, not ten pages".

## Scope

**In:** `GET /companies/:companyId/opportunities` (company-side, all statuses/types via filters), `GET /public/opportunities` and `GET /public/companies/:companySlug/opportunities/:slug` (public).

**Out:** any per-type resource or endpoint — explicitly forbidden by the v2 source document.

## Dependencies

`111` (lifecycle states must exist to filter on and to gate public visibility).

## Backend tasks

1. `GET 

`: **one endpoint**, filters for `status` (repeatable), `type` (repeatable), `workMode`, `experienceLevel` (repeatable), `officeId`, `hiringManagerId`, `skillId` (repeatable), `q`, `sort`. This single endpoint is every v2 *Jobs* nav page — do not build `/opportunities/internships`, `/opportunities/full-time`, etc.
2. Each row includes `applicationCount`/`newApplicationCount` — computed via join, `0` until `120`+ lands.
3. `GET /public/opportunities`: `status=PUBLISHED AND company.verificationStatus=VERIFIED AND NOT company.isSuspended AND (deadline in future OR absent)` — reusing the eligibility predicate established in `105`/`101`, not reimplementing it.
4. `GET /public/companies/:companySlug/opportunities/:slug`: full detail, plus for authenticated builders a `viewer: { hasApplied, applicationId, applicationStage }` block (populated once `120` exists; `null` for anonymous callers or before `120` lands).
5. Public mapper builds an explicit field list per [`../architecture/technical-design.md`](../architecture/technical-design.md) §4 — never spreads the entity. Never present: `id`, `companyId`, `hiringManagerId`+name, `applicationCount`, internal notes, street address, timestamps.

## Database tasks

No new tables. Confirm the trigram index `opportunities_title_trgm_idx` (migrations §4.4) and the partial public index `opportunities_public_idx` (§4.2) are in place from `111`.

## API tasks

`GET /companies/:companyId/opportunities`, `GET /public/opportunities`, `GET /public/companies/:companySlug/opportunities/:slug` — [`../api/opportunities.md`](../api/opportunities.md) §2–4.

## Validation rules

Standard list-query validation; unknown filter parameters rejected with `422`.

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a company's opportunity list | filtered `?type=INTERNSHIP&type=GRADUATE` | only those two types, from the one endpoint — no separate resource exists to check against |
| AC-2 | the public listing | requested | only `PUBLISHED` opportunities from `VERIFIED`, non-suspended companies |
| AC-3 | an opportunity from a company suspended mid-listing | the public endpoint is called immediately after suspension | the opportunity is already gone — no caching lag, the join predicate is live |
| AC-4 | a public opportunity detail response | inspected | contains no `id`, `companyId`, `hiringManagerId`, or `applicationCount` |
| AC-5 | an authenticated builder who has applied (once `120` exists) | views the opportunity detail | `viewer.hasApplied: true` with their application ID and stage |

## Notes for the implementer

AC-3 is the test that actually proves `105`'s suspension design works end-to-end — write it as an integration test that suspends a company via the real endpoint and immediately re-queries the public listing, not as a unit test against a mocked predicate.
