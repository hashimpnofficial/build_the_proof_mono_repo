# Ticket 204 — Featured & Archived

**Complexity:** M · **Order:** 19 · **Dependencies:** `203`

---

## Objective

Curation states with no prior implementation at all: featuring a verified proof (with a limit), and archiving/restoring across three source states. Feature spec: [`../features/proof-builder/03-proof-curation.md`](../features/proof-builder/03-proof-curation.md) "Featured"/"Archived".

## Scope

**In:** `feature`/`unfeature`/`archive`/`restore` transitions, the 6-featured limit under concurrency, the log-based restore-to-previous-state mechanism.

**Out:** templates (`205`).

## Dependencies

`203` (a `VERIFIED` proof, and the `ProofStatusEvent` log restore reads from).

## Backend tasks

1. `POST /proofs/:id/feature`: `VERIFIED → FEATURED` only. The **count-check-and-update runs in one `SERIALIZABLE` transaction** — this specific operation only, to prevent two concurrent feature requests both observing "5 featured, room for one more."
2. `POST /proofs/:id/unfeature`: `FEATURED → VERIFIED`.
3. `POST /proofs/:id/archive`: from `VERIFIED`, `FEATURED`, or `REJECTED`. Archiving a `FEATURED` proof frees its slot. **Evidence is never deleted** — archived means hidden, not destroyed.
4. `POST /proofs/:id/restore`: **reads the most recent pre-archive `ProofStatusEvent`** to determine the target state — there is no `previousStatus` column; the log is the single source of truth (avoids a second field that could disagree with it). If the pre-archive state was `FEATURED` and all 6 slots are now full, restore to `VERIFIED` instead and set `meta.downgradedFromFeatured: true` in the response — failing the restore outright would be worse.
5. `GET /proofs/:id/history`: full `ProofStatusEvent` list, newest first, owner/admin only.

## Database tasks

Extends the `proofs`/`proof_status_events` tables from `203` — no new tables. Add `featuredAt`/`archivedAt` columns to `proofs` if not already present in `200`'s full-schema migration.

## API tasks

`POST /proofs/:id/{feature,unfeature,archive,restore}`, `GET /proofs/:id/history` — [`../api/proofs.md`](../api/proofs.md) §3.

## Validation rules

VR-32: featured count ≤6.

## Acceptance criteria

AC-1 through AC-18 from [`../features/proof-builder/03-proof-curation.md`](../features/proof-builder/03-proof-curation.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a `VERIFIED` proof | featured | `FEATURED`, `featuredAt` set |
| AC-2 | a builder with 6 featured proofs | a 7th is featured | `422` with `limit:6, current:6` |
| AC-3 | a builder with 5 featured proofs | two feature requests race | one `200`, one `422` — never 7, proven by an actual concurrent test |
| AC-4 | a `FEATURED` proof | archived | `ARCHIVED`, slot freed, evidence intact |
| AC-5 | a proof archived from `FEATURED` with 5 of 6 slots now used | restored | `FEATURED` |
| AC-6 | a proof archived from `FEATURED` with all 6 slots now used | restored | `VERIFIED` with `meta.downgradedFromFeatured: true` |
| AC-7 | a `REJECTED` proof | archived then restored | returns to `REJECTED` |
| AC-8 | an archived proof attached to an application (once `120`/`300` exist) | viewed by the company | snapshot renders with `proofAvailable: false` |
| AC-9 | a non-owner | features or archives someone else's proof | `404` |

## Notes for the implementer

AC-3's concurrency test is the ticket's real proof of correctness — a sequential test that features 6 proofs one at a time and then rejects a 7th does not prove the `SERIALIZABLE` transaction actually prevents a race; fire two simultaneous requests and assert exactly one succeeds.
