# Ticket 203 — Review Transitions

**Complexity:** L · **Order:** 17 · **Dependencies:** `202`

---

## Objective

Claim, release, verify, request-revision, reject — the reviewer-side transitions that make `VERIFIED` reachable, plus the module seam function the Company branch depends on for proof attachment. Feature spec: [`../features/proof-builder/02-proof-review-workflow.md`](../features/proof-builder/02-proof-review-workflow.md).

**This ticket unblocks `120`** — nothing in the Company branch can attach a proof to an application until `getAttachableProof()` exists here.

## Scope

**In:** claim (conditional-update concurrency), release, verify, request-revision, reject; `proof_reviews` table; the minimal unclaimed-queue endpoint; the module-boundary export function.

**Out:** reviewer queue prioritization/SLA/assignment/workload — deliberately deferred to a future Mentor module, per [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-05. This ticket exposes the transitions that module will build on; it does not build that module.

## Dependencies

`202` (a proof must be `SUBMITTED` to claim).

## Backend tasks

1. `POST /review/proofs/:id/claim`: implemented as a **conditional update**, not check-then-act:
   ```sql
   UPDATE proofs SET status='UNDER_REVIEW', reviewer_id=$1, claimed_at=now()
   WHERE id=$2 AND status='SUBMITTED';
   ```
   Zero rows affected → `409 PROOF_ALREADY_CLAIMED` with `details.claimedBy`. This is the actual concurrency guarantee — a check-then-act implementation would race under load.
2. `POST /review/proofs/:id/release`: clears `reviewerId`/`claimedAt`, returns to `SUBMITTED`. Claiming reviewer or admin only.
3. `POST /review/proofs/:id/verify`: sets `verifiedAt`, **freezes `slug`**, makes the proof public, creates `ProofMetric` if absent, writes a `ProofReview(decision=VERIFIED)` row, clears the claim.
4. `POST /review/proofs/:id/request-revision` and `.../reject`: `reason` required ≥20 chars (`422 REVIEW_REASON_REQUIRED` otherwise), writes the corresponding `ProofReview` row, clears the claim. **`REJECTED` is terminal** — no PRD-v1.2-style cooldown-then-redraft path.
5. `GET /review/proofs/queue`: unclaimed `SUBMITTED` proofs only, oldest first, filterable by `skillCategoryId`/`skillId`. **A mentor sees `SUBMITTED` proofs and proofs they have claimed — nothing else.** This deliberately does *not* port the old Firestore rule's bare `isMentor()` grant, which let every mentor read every proof including other builders' drafts.
6. **The module-boundary export**:
   ```ts
   // modules/proof/proof.service.ts
   export async function getAttachableProof(proofId: string, ownerId: string) {
     // throws PROOF_NOT_OWNED_BY_APPLICANT or PROOF_NOT_ATTACHABLE
     // returns { id, title, summary, slug, verifiedAt } or throws
   }
   ```
   This is the **only** function the Company module (`120`) is permitted to call into this module. Keep its return shape minimal and stable.

## Database tasks

`proof_status_events` (if not already added by `202`) and `proof_reviews` tables — migration `08_proof_lifecycle` per [`../database/migrations.md`](../database/migrations.md) §2. `ReviewDecision` enum. Partial index (§4.2): `proofs_review_queue_idx` (`WHERE status='SUBMITTED'`). CHECK constraint (§4.3): `proof_verified_at_present`.

## API tasks

`GET /review/proofs/queue`, `POST /review/proofs/:id/{claim,release,verify,request-revision,reject}` — [`../api/proofs.md`](../api/proofs.md) §5.

## Validation rules

VR-30, VR-31: revision/rejection reason ≥20 chars.

## Acceptance criteria

The full checklist from [`../workflows/proof-lifecycle.md`](../workflows/proof-lifecycle.md) §10, plus AC-4 through AC-16 from [`../features/proof-builder/02-proof-review-workflow.md`](../features/proof-builder/02-proof-review-workflow.md), notably:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a `SUBMITTED` proof | reviewers A and B claim simultaneously | one `200`, one `409 PROOF_ALREADY_CLAIMED` — proven by an actual concurrent test, not a sequential one |
| AC-2 | a proof claimed by A | B attempts to verify it | `403 PROOF_NOT_CLAIMED_BY_YOU` |
| AC-3 | an `UNDER_REVIEW` proof | verified | `VERIFIED`, `verifiedAt` set, publicly readable, slug frozen, `ProofReview` written |
| AC-4 | revision requested with a 19-character reason | attempted | `422 REVIEW_REASON_REQUIRED` |
| AC-5 | a `REJECTED` proof | any resubmission path attempted | `409` — no redraft path exists |
| AC-6 | mentor B, not the claimer | reads a proof claimed by A directly | `404` |
| AC-7 | a `DRAFT` proof | listed or read by any mentor | absent from the queue; direct read is `404` |
| AC-8 | `getAttachableProof()` | called with a proof owned by someone else | throws, mapping to `403 PROOF_NOT_OWNED_BY_APPLICANT` at the caller |
| AC-9 | `getAttachableProof()` | called with a `DRAFT` proof | throws, mapping to `422 PROOF_NOT_ATTACHABLE` |

## Notes for the implementer

This is a **critical-path ticket** — `120` cannot start until it's done. Prioritize the seam function's contract stability: once `120` is built against `{id, title, summary, slug, verifiedAt}`, changing that shape means a coordinated change across both modules. Get the shape right before merging.
