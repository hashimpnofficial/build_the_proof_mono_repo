# Ticket 111 — Opportunity Lifecycle

**Complexity:** M · **Order:** 25 · **Dependencies:** `110`, `105`

---

## Objective

The publish/close/archive/restore state machine, its completeness gate, and the frozen-fields-once-published rule. Feature spec: [`../features/company/04-opportunity-management.md`](../features/company/04-opportunity-management.md) "Lifecycle".

## Scope

**In:** `DRAFT → PUBLISHED → CLOSED → ARCHIVED` transitions, the two publish gates (verification + completeness), field-freezing on publish, `duplicate` as the reopen alternative.

**Out:** the public listing that surfaces `PUBLISHED` opportunities (`112`); applications against published opportunities (`120`+).

## Dependencies

`110` (the opportunity entity), `105` (company verification status is the first publish gate).

## Backend tasks

1. State machine as a data table (`OPPORTUNITY_TRANSITIONS`), mirroring the pattern in [`../architecture/technical-design.md`](../architecture/technical-design.md) §3 — not an `if`-chain.
2. `POST /opportunities/:id/publish`, three gates in order:
   - **Company verification**: `409 COMPANY_NOT_VERIFIED` (or `403 COMPANY_SUSPENDED`) if not eligible.
   - **Completeness**: description ≥100 chars, ≥1 skill, `officeId` required unless `workMode=REMOTE`, all unmet conditions reported at once (`422 OPPORTUNITY_INCOMPLETE`).
   - **Deadline**: `applicationDeadline` (if set) must be in the future (`422 OPPORTUNITY_DEADLINE_PASSED`).
3. On publish: sets `publishedAt`, freezes `type`/`title`/`slug`, and — coordinating with `100` — triggers the company's slug-freeze if this is the company's first-ever publish.
4. `POST /opportunities/:id/close`: `PUBLISHED → CLOSED`. **Does not touch any application** — the pipeline (once `120`/`121` exist) stays fully workable on a closed opportunity.
5. `POST /opportunities/:id/archive`: `CLOSED` only. Archived is read-only — no further stage transitions on its applications.
6. **No `CLOSED → PUBLISHED` endpoint exists.** `POST /opportunities/:id/duplicate` creates a fresh `DRAFT` copy (all fields except status/slug/timestamps/applications) as the supported repost path.
7. `PATCH /opportunities/:id` on a `PUBLISHED` opportunity: reject changes to `type`/`title`/`slug` (`409 OPPORTUNITY_FIELD_FROZEN`), allow and **audit** everything else.

## Database tasks

No new tables — extends `110`'s `opportunities` table with the lifecycle timestamps (`publishedAt`, `closedAt`, `archivedAt`) if not already present. Raw SQL index from migrations §4.2: `opportunities_public_idx` (partial, `WHERE status='PUBLISHED'`).

## API tasks

`POST /opportunities/:id/{publish,close,archive,restore,duplicate}` — [`../api/opportunities.md`](../api/opportunities.md) §2.

## Validation rules

VR-104, VR-105: frozen-field rejection, publish completeness gate (all unmet conditions reported together).

## Acceptance criteria

Full list from [`../features/company/04-opportunity-management.md`](../features/company/04-opportunity-management.md), notably:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | an `UNVERIFIED` company's draft | publish attempted | `409 COMPANY_NOT_VERIFIED` |
| AC-2 | a verified company's opportunity missing skills and a required office | publish attempted | `422` listing **both** |
| AC-3 | a `PUBLISHED` opportunity | `type` changed | `409 OPPORTUNITY_FIELD_FROZEN` |
| AC-4 | a `PUBLISHED` opportunity | `description` changed | succeeds, audited |
| AC-5 | a `PUBLISHED` opportunity with active applications (once `120` exists) | closed | `CLOSED`; every application remains movable |
| AC-6 | a `CLOSED` opportunity | reopen attempted via any route | no such endpoint — `404` |
| AC-7 | a `CLOSED` opportunity | archived then duplicated | the archive is untouched; the duplicate is a fresh `DRAFT` with a new slug |

## Notes for the implementer

The "no reopen" design (AC-6) is a deliberate product decision, not a missing feature — do not add a workaround endpoint. If a future ticket needs it, that's a conversation for a new ADR, not a quiet addition here.
