# Ticket 121 — Pipeline Stage Transitions + History

**Complexity:** L · **Order:** 31 · **Dependencies:** `120`

---

## Objective

The nine-stage state machine: forward movement (with skips), single-step backward correction, rejection, hire, and the immutable transition log. Full design: [`../workflows/application-pipeline.md`](../workflows/application-pipeline.md).

## Scope

**In:** `POST /applications/:id/stage`, `POST /applications/:id/reject`, `PATCH /applications/:id/notes`, `GET /applications/:id/history`, the optimistic-concurrency token, the three-note-field separation.

**Out:** company/builder list views (`122`/`123`); bulk operations (`122`).

## Dependencies

`120` (applications must exist at `APPLIED` to have stages to transition).

## Backend tasks

1. `APPLICATION_TRANSITIONS` as a data table, identical pattern to `PROOF_TRANSITIONS` in [`../architecture/technical-design.md`](../architecture/technical-design.md) §3.
2. Ordinal-based movement rules: forward may skip any distance (one event, both endpoints — not a synthesised chain of intermediate events); backward is **exactly one ordinal**, requires `note`, audited; `HIRED` only from `OFFER`; `HIRED`/`REJECTED` terminal.
3. `POST /applications/:id/stage` accepts `expectedUpdatedAt` — a stale value is `409 CONCURRENT_MODIFICATION`. This is not optional: two recruiters working the same board simultaneously is the normal case, and without the token the second write silently overwrites the first with no signal.
4. `POST /applications/:id/reject`: `reason` required ≥20 chars, stored in `rejectionReason` — **internal only, never returned to the applicant**. Separate `candidateMessage` field, optional, is what the applicant actually sees.
5. `internalNote` (via `PATCH /applications/:id/notes`), `rejectionReason`, and `candidateMessage` are **three separate database columns**, not one column with an `isPublic` flag — the applicant-facing mapper (built in `123`) must structurally be unable to read the first two, not merely configured not to.
6. Every transition writes `stage`, `stageChangedAt` on the application **and** appends an `ApplicationStageEvent` — same transaction. A consistency check (`applications.stage` == latest event's `to_stage`) belongs in the test suite, not just a hope.

## Database tasks

No new tables — `application_stage_events` already exists from `120`'s migration. Confirm the partial index `applications_active_idx` (migrations §4.2, excluding `HIRED`/`REJECTED`/withdrawn) is in place for pipeline-board queries.

## API tasks

`POST /applications/:id/stage`, `POST /applications/:id/reject`, `PATCH /applications/:id/notes`, `GET /applications/:id/history` — [`../api/applications.md`](../api/applications.md) §4, §3 (history).

## Validation rules

VR-114 through VR-122: `toStage` enum excluding `REJECTED`, backward-step-of-one enforcement, note-required-on-backward, rejection reason ≥20 chars, `expectedUpdatedAt` match.

## Acceptance criteria

The full checklist from [`../workflows/application-pipeline.md`](../workflows/application-pipeline.md) §10 — 24 items — plus the feature spec's AC-3 through AC-8, notably:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | an application at `APPLIED` | moved directly to `SHORTLISTED` | one event records `APPLIED → SHORTLISTED`, no intermediate events synthesised |
| AC-2 | an application at `INTERVIEW` | moved back to `APPLIED` (two ordinals) | `409 APPLICATION_BACKWARD_STEP_INVALID` |
| AC-3 | a one-ordinal backward move with no `note` | attempted | `422 STAGE_NOTE_REQUIRED` |
| AC-4 | an application at `HIRED` | any further transition attempted | `409 APPLICATION_TERMINAL` |
| AC-5 | a rejection with a 10-character reason | attempted | `422 REJECTION_REASON_REQUIRED` |
| AC-6 | `rejectionReason` set on a rejected application | the applicant's own view of it is inspected (once `123` exists) | the field is **entirely absent**, not null or empty-string — structurally unreadable, not filtered |
| AC-7 | two recruiters loading the same application, both attempting a stage move | the second submits with a now-stale `expectedUpdatedAt` | `409 CONCURRENT_MODIFICATION` |
| AC-8 | a `HIRING_MANAGER` not named on the opportunity | attempts any stage move | `403` |

## Notes for the implementer

This is the most complex ticket in the Company branch — the combination of ordinal-based movement, mandatory concurrency tokens, and the three-way note separation deserves the full test checklist from `workflows/application-pipeline.md` §10, not a representative subset. Do not let `internalNote`/`rejectionReason` leak through a generic "return the full row" pattern anywhere — every response touching an application must go through a mapper that explicitly excludes them for non-company callers.
