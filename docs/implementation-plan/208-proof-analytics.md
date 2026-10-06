# Ticket 208 — Proof Analytics Counters

**Complexity:** M · **Order:** 26 · **Dependencies:** `203`, `207`

---

## Objective

Per-proof and aggregate analytics — views, saves, verification rate — computed from the row-based counters `207` established, never from a client-writable integer. Feature spec: [`../features/proof-builder/05-builder-profile-portfolio.md`](../features/proof-builder/05-builder-profile-portfolio.md) "Analytics".

## Scope

**In:** `GET /proofs/:id/analytics`, `GET /proofs/analytics/summary`.

**Out:** the underlying `ProofView`/`ProofSave` recording mechanisms — those are `207`'s.

## Dependencies

`203` (statuses to aggregate over), `207` (`proof_views`/`proof_saves` tables and their recording endpoints must exist first).

## Backend tasks

1. `GET /proofs/:id/analytics`: owner only. `views.total`/`last7Days`/`last30Days`, `saves.total`, `viewsByDay` (last 30 days), `lastViewedAt` — all computed from `proof_views`/`proof_saves` rows, never from a stored mutable counter.
2. `GET /proofs/analytics/summary`: aggregate across the builder's own proofs. `totals` by status (all 8), **`verificationRate` = verified ÷ ever-submitted, returned as `null` — not `0` — when nothing has been submitted** (a `0` would misleadingly read as "everything failed"). `topProofs` by views.
3. Both endpoints read from `ProofMetric` (the pre-aggregated roll-up) where possible for performance, falling back to the raw `proof_views`/`proof_saves` tables for the day-bucketed series.

## Database tasks

No new tables — relies entirely on `proof_metrics`/`proof_views`/`proof_saves` from `207`. Confirm indexes support the day-bucketed query efficiently (`(proofId, viewedOn)` from `207`'s migration).

## API tasks

`GET /proofs/:id/analytics`, `GET /proofs/analytics/summary` — [`../api/proofs.md`](../api/proofs.md) §4.

## Validation rules

None beyond standard auth/ownership checks.

## Acceptance criteria

AC-13 from [`../features/proof-builder/05-builder-profile-portfolio.md`](../features/proof-builder/05-builder-profile-portfolio.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a proof with 1,842 total views, 96 in the last 7 days | analytics requested | figures match exactly, computed from `proof_views` rows |
| AC-2 | a builder with 0 submitted proofs | requests their analytics summary | `verificationRate: null`, not `0` |
| AC-3 | a builder with 5 verified out of 10 ever-submitted | requests their summary | `verificationRate: 0.5` |
| AC-4 | a non-owner | requests another builder's `GET /proofs/:id/analytics` | `403` or `404` per the standard ownership check |

## Notes for the implementer

This is intentionally a thin, mostly read-only ticket — its only real design decision is the `null`-vs-`0` verification-rate distinction. Don't let it grow scope into trend forecasting or comparative benchmarking; that belongs to a future Analytics Platform service.
