# Ticket 202 — Submit Gate

**Complexity:** S · **Order:** 15 · **Dependencies:** `200`, `201`

---

## Objective

The `DRAFT`/`REVISION_REQUESTED → SUBMITTED` transition and its completeness gate. Feature spec: [`../features/proof-builder/02-proof-review-workflow.md`](../features/proof-builder/02-proof-review-workflow.md) "Submitting".

## Scope

**In:** `POST /proofs/:id/submit`, the six-condition gate (all reported at once), `submitCount` tracking, the first `ProofStatusEvent` beyond creation.

**Out:** claim/review/decide (`203`) — this ticket only gets a proof *into* the queue, not through it.

## Dependencies

`200` (the proof entity), `201` (evidence must exist to satisfy the gate).

## Backend tasks

1. Establish `PROOF_TRANSITIONS` as a data table per [`../architecture/technical-design.md`](../architecture/technical-design.md) §3 — this ticket implements the `submit` transition; `203`/`204` extend the same table rather than inventing a parallel mechanism.
2. Gate evaluation: title present+bounded, summary present+bounded, description ≥50 chars, `skillCategoryId` present, ≥1 skill, ≥1 `READY` evidence item — **every unmet condition returned in one response**, not the first found.
3. On success: `submittedAt` set, `submitCount` incremented, any stale `reviewerId` cleared, `ProofStatusEvent` appended — all in one transaction.
4. This replaces the old `submitProofForReview()`, which did **no status check whatsoever** — implement the transition-table guard (`409 PROOF_INVALID_TRANSITION` from any state not in `[DRAFT, REVISION_REQUESTED]`) as the explicit fix.

## Database tasks

Extend `06_proof_core`/new migration `08_proof_lifecycle` (coordinate with `203`, which needs the same migration for `proof_status_events`/`proof_reviews`) — the `proof_status_events` table if not already present.

## API tasks

`POST /proofs/:id/submit` — [`../api/proofs.md`](../api/proofs.md) §3.

## Validation rules

VR-29: the six-condition submission gate, all failures reported together.

## Acceptance criteria

AC-1 through AC-3 from [`../workflows/proof-lifecycle.md`](../workflows/proof-lifecycle.md) §10, scoped to what this ticket alone can test (claim/review land in `203`):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a draft missing evidence and with a 23-character description | submitted | `422` listing **both** failures in one response |
| AC-2 | a complete draft | submitted | `SUBMITTED`, `submittedAt` set, `submitCount=1`, one status event |
| AC-3 | a proof directly seeded at `VERIFIED` | submit attempted | `409 PROOF_INVALID_TRANSITION` with `allowedFrom` |
| AC-4 | a `REVISION_REQUESTED` proof (seeded directly, since `203` isn't built yet) | resubmitted | `SUBMITTED`, `submitCount` increments from its prior value |

## Notes for the implementer

Because `203` (claim/verify/reject) hasn't landed yet when this ticket ships, its tests for non-`DRAFT` source states must seed proofs directly via the repository/fixture layer rather than driving them through the API. Do not skip those tests — the guard logic is exactly what fixes the old system's most dangerous bug (a status-check-free submit endpoint).
