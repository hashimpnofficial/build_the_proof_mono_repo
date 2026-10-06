# Feature — Proof Review Workflow

**Requirements:** `PB-06`, `PB-07`, `PB-08`, `PB-09`
**Tickets:** `202`, `203`
**API:** [`../../api/proofs.md`](../../api/proofs.md) §3, §5 · **Lifecycle:** [`../../workflows/proof-lifecycle.md`](../../workflows/proof-lifecycle.md)

---

## What it does

Takes a proof from a private draft to a public, human-verified credential. This is the platform's core value proposition: a proof is trustworthy because a person looked at it and said so, on the record.

v2 Cross-Dashboard Flow 1: *Create Proof → Submit for Review → Mentor: Review Queue → Approve / Request Revision → Verified Proof appears in Career Profile & Portfolio.*

---

## Module boundary

This module owns the **transitions**. It does not own the reviewer's experience.

| In scope | Out of scope (future Mentor module) |
|---|---|
| Submit, claim, release, verify, request revision, reject | Reviewer queue prioritisation and assignment |
| The claim lock and its concurrency guarantee | SLA timers, overdue flagging, escalation |
| `ProofReview` provenance records | Reviewer workload, capacity, earnings |
| A minimal unclaimed queue endpoint | Reviewer analytics and quality scoring |

Without the transitions here, `VERIFIED` would be unreachable and the module would not function. A future Mentor module builds its workflow **on top of** these endpoints rather than replacing them. See [`../../analysis/04-conflicts.md`](../../analysis/04-conflicts.md) C-05.

---

## Submitting

`DRAFT` or `REVISION_REQUESTED` → `SUBMITTED`.

### The gate

Six conditions, all evaluated server-side, **all reported at once**:

| Condition |
|---|
| `title` present, 5–160 |
| `summary` present, 10–280 |
| `description` ≥ 50 characters |
| `skillCategoryId` present and active |
| ≥ 1 skill |
| ≥ 1 piece of `READY` evidence |

```json
{
  "code": "PROOF_TRANSITION_BLOCKED",
  "details": { "unmet": [
    { "field": "description", "rule": "minLength", "expected": 50, "actual": 23 },
    { "field": "evidence",    "rule": "minItems",  "expected": 1,  "actual": 0 }
  ]}
}
```

Reporting every failure is not a nicety. A submit button that fails three times for three different reasons is a form people abandon.

The gate is `422` — the state is right, a precondition is not. A wrong state is `409`.

### What submitting does

Sets `submittedAt`, increments `submitCount`, clears any stale `reviewerId`, appends a `ProofStatusEvent` — all in one transaction.

> The old `submitProofForReview(proofId)` did **no status check whatsoever**. A crafted call could revert a `Verified` proof to `Pending Verification`. There was no gate, no event, and no guard.

---

## Claiming

`SUBMITTED` → `UNDER_REVIEW`, locking the proof to one reviewer.

Implemented as a conditional update:

```sql
UPDATE proofs SET status = 'UNDER_REVIEW', reviewer_id = $1, claimed_at = now()
WHERE id = $2 AND status = 'SUBMITTED';
```

Zero rows affected → `409 PROOF_ALREADY_CLAIMED`, with `details.claimedBy`. Two reviewers pressing the button simultaneously cannot both win, and no application-level check-then-act is involved.

**Releasing** returns the proof to `SUBMITTED` and clears the claim — for a reviewer who picks up something outside their expertise, or has to stop.

### What a reviewer can see

| | Readable |
|---|---|
| `SUBMITTED` proofs | any `MENTOR` — this is the queue |
| `UNDER_REVIEW` proofs | **only the claiming reviewer**, plus admins |
| everything else | no |

The old Firestore rule granted bare `isMentor()` on the proofs read, so **every mentor could read every proof**, including other builders' drafts. That is not ported.

---

## Deciding

Three named endpoints, not one endpoint with a `decision` field. Three different guards, three different reason requirements, three different audit actions — a switch statement would hide all of that.

| Decision | Result | Reason | Side effects |
|---|---|---|---|
| **Verify** | `VERIFIED` | optional | `verifiedAt` set · **slug frozen** · proof becomes public · `ProofMetric` created · `ProofReview` written |
| **Request revision** | `REVISION_REQUESTED` | **required, ≥ 20 chars** | claim cleared · `ProofReview` written |
| **Reject** | `REJECTED` | **required, ≥ 20 chars** | claim cleared · `ProofReview` written |

### Reasons are mandatory and substantive

A revision request the builder cannot act on wastes both sides' time. Twenty characters is a low bar that still rules out "no" and "fix it".

The reason is shown to the builder. It is **never public** — it appears in no public response, ever.

### Provenance

Every decision writes a `ProofReview` row: reviewer, decision, reason, `claimedAt`, `decidedAt`. It is never updated.

This answers "who verified this, when, and on what grounds" — which is the entire value of the platform. Without it, `VERIFIED` would be an unattributed boolean. The old system had only a `reviewNotes` string overwritten on the proof.

---

## Resubmitting

`REVISION_REQUESTED` → edit → submit → `SUBMITTED`. `submitCount` increments; the previous `ProofReview` stays on the record.

The proof re-enters the general queue. It is **not** routed back to the original reviewer: reviewer availability is a Mentor-module concern, and holding a proof for one person is how queues stall.

---

## Rejection is terminal

There is no cooldown-then-redraft path. PRD v1.2 had `Rejected → (cooldown) → Draft`; that is dropped.

A rejected proof that becomes a draft again makes the audit trail dishonest — the record would show a proof that was never rejected. The builder archives it and creates a new one. The rejection stays on the record where it belongs.

---

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a draft missing evidence and with a 23-character description | submitted | `422` listing **both** failures |
| AC-2 | a complete draft | submitted | `SUBMITTED`, `submittedAt` set, `submitCount = 1`, one status event |
| AC-3 | a `VERIFIED` proof | submitted | `409 PROOF_INVALID_TRANSITION` with `allowedFrom` |
| AC-4 | a `SUBMITTED` proof | reviewers A and B claim simultaneously | one `200`, one `409 PROOF_ALREADY_CLAIMED` |
| AC-5 | a proof claimed by A | B attempts to verify it | `403 PROOF_NOT_CLAIMED_BY_YOU` |
| AC-6 | a proof claimed by A | an admin verifies it | succeeds |
| AC-7 | a proof claimed by A | A releases it | `SUBMITTED`, `reviewerId` null |
| AC-8 | an `UNDER_REVIEW` proof | verified | `VERIFIED`, `verifiedAt` set, publicly readable, `ProofReview` written |
| AC-9 | an `UNDER_REVIEW` proof | revision requested with a 19-character reason | `422 REVIEW_REASON_REQUIRED` |
| AC-10 | an `UNDER_REVIEW` proof | revision requested with a 40-character reason | `REVISION_REQUESTED`, claim cleared |
| AC-11 | a `REVISION_REQUESTED` proof | edited and resubmitted | `SUBMITTED`, `submitCount = 2`, prior `ProofReview` retained |
| AC-12 | a `REJECTED` proof | submitted | `409` — no redraft path |
| AC-13 | a `SUBMITTED` proof | a mentor lists the queue | it appears |
| AC-14 | a proof claimed by A | mentor B reads it directly | `404` |
| AC-15 | a `DRAFT` proof | any mentor lists the queue or reads it | absent; direct read is `404` |
| AC-16 | a verified proof | its public response is inspected | no reviewer notes, no reason, no `ProofReview` |
| AC-17 | a verified proof | its title is changed by an admin | the slug does not change |
| AC-18 | any decision | it fails mid-transaction | no status change, no event, no `ProofReview` — all or nothing |
| AC-19 | a builder | they call any reviewer endpoint | `403` |
| AC-20 | `GET /proofs/:id/history` after a full cycle | read by the owner | every transition appears, newest first, with actor and reason |

---

## Comparison

| | Old | New |
|---|---|---|
| Submit guard | **none** | six conditions, all reported |
| Status check on submit | **none** — could revert a verified proof | table-driven, `409` on illegal |
| Claim | did not exist | conditional update, single holder |
| Reviewer scope | **every mentor could read every proof** | `SUBMITTED` + own claims only |
| Decision record | a `reviewNotes` string on the proof | immutable `ProofReview` per decision |
| Reason requirement | none | ≥ 20 chars for revision and rejection |
| Transition history | none | `ProofStatusEvent`, same transaction |
| Rejection | `→ (cooldown) → Draft` | terminal |
