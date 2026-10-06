# Ticket 110 — Opportunity CRUD

**Complexity:** M · **Order:** 22 · **Dependencies:** `100`, `101`, `102`, `104`, `005`

---

## Objective

Create, read, and edit job postings — drafts, before any publish-gating logic. Feature spec: [`../features/company/04-opportunity-management.md`](../features/company/04-opportunity-management.md).

**Entirely greenfield** — no `Opportunity`/`Job` entity exists anywhere in the old codebase.

## Scope

**In:** `opportunities`, `opportunity_skills` tables; create/read/update/delete for `DRAFT` opportunities; the ten-role-type enum modeled verbatim; `workMode` as a distinct field from `type`.

**Out:** publish/close/archive transitions (`111`); the public filterable listing (`112`).

## Dependencies

`100`/`101`/`102` (company, and its offices for `officeId` references), `104` (the `canManageOpportunity` policy), `005` (skill validation).

## Backend tasks

1. `modules/opportunity/` — full seven-file structure.
2. `POST /companies/:companyId/opportunities`: creatable at **any** company verification status — publishing is what's gated, not drafting (that gate lives in `111`).
3. Ten-value `OpportunityType` enum exactly as enumerated in v2's picker: `FULL_TIME, PART_TIME, INTERNSHIP, APPRENTICESHIP, FREELANCE, CONTRACT, CAMPUS, GRADUATE, REMOTE, WALK_IN`. Separate `WorkMode` enum (`ON_SITE, HYBRID, REMOTE`) — `type=REMOTE` and `workMode=REMOTE` are deliberately independent; see `AD-07` in [`../assumptions-and-decisions.md`](../assumptions-and-decisions.md).
4. `PUT /opportunities/:id/skills`: whole-set replacement, not incremental add/remove — validated via `005`'s `validateSkillIds()`.
5. Compensation fields: all-or-nothing (min, max, currency, period together or none), `min ≤ max` — enforced by both a `CHECK` constraint and schema validation for a clean error before the DB round-trip.
6. `officeId` and `hiringManagerId`, when set, must belong to the **same company** — validated in the service, not trusted from the client.
7. `slug` unique **within the company** (not globally) — `orbit-commerce/backend-engineer` and `acme/backend-engineer` coexist.

## Database tasks

Migration `15_opportunity_core` per [`../database/migrations.md`](../database/migrations.md) §2 — `opportunities` and `opportunity_skills` tables, `OpportunityStatus`/`OpportunityType`/`WorkMode`/`ExperienceLevel`/`CompensationPeriod` enums. Raw SQL from §4.3: `opportunities_compensation_shape`, `opportunities_office_required`, `opportunities_headcount_positive` CHECK constraints. Index `(companyId, slug)` unique.

## API tasks

`POST/GET /companies/:companyId/opportunities`, `GET/PATCH/DELETE /opportunities/:id`, `PUT /opportunities/:id/skills` — [`../api/opportunities.md`](../api/opportunities.md) §1.

## Validation rules

VR-89 through VR-103 from [`../validation-rules.md`](../validation-rules.md): title 5–160, enums for type/workMode/experienceLevel, description ≤20000, compensation all-or-nothing with `min≤max`, headcount ≥1, officeId/hiringManagerId same-company checks.

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | an `UNVERIFIED` company | it creates a draft opportunity | succeeds — drafting is never gated |
| AC-2 | an opportunity with `compensationMin` set, `compensationMax` absent | saved | `422 COMPENSATION_RANGE_INVALID` |
| AC-3 | a `hiringManagerId` belonging to a different company | set on an opportunity | `422 REFERENCED_ENTITY_NOT_FOUND` |
| AC-4 | two companies each posting "Backend Engineer" | both create the opportunity | both succeed with company-scoped slugs (`orbit-commerce/backend-engineer`, `acme/backend-engineer`) |
| AC-5 | a `DRAFT` opportunity | deleted | `204`, cascades to `opportunity_skills` |
| AC-6 | a `RECRUITER` | creates an opportunity | succeeds |
| AC-7 | a `VIEWER` | attempts to create an opportunity | `403` |

## Notes for the implementer

Do not implement `publish`/`close`/`archive` here — that's `111`, and it's where the interesting gating logic lives. This ticket is deliberately just the shape of the resource plus its skills join.
