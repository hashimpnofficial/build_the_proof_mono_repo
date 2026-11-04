# Workflow — Proof Lifecycle

The proof state machine: states, transitions, guards, side effects.

> **Status (2026-11-03): this document is only partly current.** The implemented model is **owner publication**: the builder publishes their own proof and there is no reviewer. The section immediately below describes that, taken from `backend/src/modules/proof/proof.state.ts`, which is the real source of truth. Everything after the "Retired design" divider describes the earlier mentor-review workflow (`SUBMITTED`, `UNDER_REVIEW`, `VERIFIED`, `REVISION_REQUESTED`, `REJECTED`), which no longer exists in the code. An earlier version of this page claimed a test kept it in sync with the code; no such test exists.

## Current behaviour (owner publication)

| State | Meaning | Public | Owner may edit |
|---|---|:-:|:-:|
| `DRAFT` | being written; may be private, unlisted or public by visibility | by visibility | ✅ |
| `PUBLISHED` | the owner submitted it; visible according to its visibility setting | by visibility | ✅ (still editable) |
| `FEATURED` | published and pinned to the builder's portfolio | by visibility | ✅ |
| `ARCHIVED` | hidden but kept on record | ❌ | ❌ until restored |

| Action | From | To | Guard |
|---|---|---|---|
| `submit` (publish) | `DRAFT` | `PUBLISHED` | the proof must be complete: title 5+, summary 10+, description 50+ characters, a skill category, at least one skill, and at least one ready evidence item or content block (`assertPublishable`) |
| `feature` | `PUBLISHED` | `FEATURED` | |
| `unfeature` | `FEATURED` | `PUBLISHED` | |
| `archive` | `DRAFT`, `PUBLISHED`, `FEATURED` | `ARCHIVED` | |
| `restore` | `ARCHIVED` | `DRAFT` | |

Attaching a proof to a job application or a challenge submission uses the same completeness check (BR-84), whether or not the proof is published yet, and stores a snapshot.

---

## Retired design (mentor review): kept for history only

---

## 1. States

| State | Meaning | Public | Owner may edit | Terminal |
|---|---|:-:|:-:|:-:|
| `DRAFT` | being written | ❌ | ✅ | — |
| `SUBMITTED` | awaiting a reviewer claim | ❌ | ❌ | — |
| `UNDER_REVIEW` | claimed by a reviewer | ❌ | ❌ | — |
| `VERIFIED` | approved; a public credential | ✅ | ❌ | — |
| `FEATURED` | verified **and** pinned to the portfolio | ✅ | ❌ | — |
| `REVISION_REQUESTED` | returned for changes | ❌ | ✅ | — |
| `REJECTED` | did not meet the bar | ❌ | ❌ | ✅ ¹ |
| `ARCHIVED` | hidden from public view, kept on record | ❌ | ❌ | ✅ ¹ |

¹ Terminal for forward progress. `REJECTED` can be archived; `ARCHIVED` can be restored.

---

## 2. Diagram

```
                            ┌──────────── resubmit ────────────┐
                            │                                  │
                            ▼                                  │
   create              ┌───────┐   submit    ┌───────────┐     │
  ─────────────────────▶│ DRAFT │───────────▶│ SUBMITTED │     │
                        └───┬───┘             └─────┬─────┘     │
                            │                   ▲   │           │
                        delete                  │  claim        │
                       (draft only)          release │          │
                            │                   │   ▼           │
                            ▼             ┌──────────────┐      │
                        (removed)         │ UNDER_REVIEW │      │
                                          └──────┬───────┘      │
                              ┌──────────────────┼──────────────┴──────────┐
                       verify │      requestRevision                 reject│
                              ▼                  ▼                         ▼
                        ┌──────────┐  ┌────────────────────┐        ┌──────────┐
                        │ VERIFIED │  │ REVISION_REQUESTED │        │ REJECTED │
                        └────┬─────┘  └────────────────────┘        └────┬─────┘
                     feature │ ▲                                         │
                             ▼ │ unfeature                               │
                        ┌──────────┐                                     │
                        │ FEATURED │                                     │
                        └────┬─────┘                                     │
                             │                                           │
                             └────────── archive ──────────┬─────────────┘
                                                           ▼
                                                     ┌──────────┐
                                                     │ ARCHIVED │
                                                     └────┬─────┘
                                                          │ restore
                                                          ▼
                                            (the pre-archive state)
```

---

## 3. Transition table

| # | Action | From | To | Actor | Guard | Endpoint |
|---:|---|---|---|---|---|---|
| 1 | `create` | — | `DRAFT` | `BUILDER` | — | `POST /proofs` |
| 2 | `submit` | `DRAFT`, `REVISION_REQUESTED` | `SUBMITTED` | owner | submission gate (§4) | `POST /proofs/:id/submit` |
| 3 | `claim` | `SUBMITTED` | `UNDER_REVIEW` | `MENTOR`, `ADMIN` | not already claimed | `POST /review/proofs/:id/claim` |
| 4 | `release` | `UNDER_REVIEW` | `SUBMITTED` | claiming reviewer, `ADMIN` | — | `POST /review/proofs/:id/release` |
| 5 | `verify` | `UNDER_REVIEW` | `VERIFIED` | claiming reviewer, `ADMIN` | — | `POST /review/proofs/:id/verify` |
| 6 | `requestRevision` | `UNDER_REVIEW` | `REVISION_REQUESTED` | claiming reviewer, `ADMIN` | reason ≥ 20 chars | `POST /review/proofs/:id/request-revision` |
| 7 | `reject` | `UNDER_REVIEW` | `REJECTED` | claiming reviewer, `ADMIN` | reason ≥ 20 chars | `POST /review/proofs/:id/reject` |
| 8 | `feature` | `VERIFIED` | `FEATURED` | owner | ≤ 6 featured | `POST /proofs/:id/feature` |
| 9 | `unfeature` | `FEATURED` | `VERIFIED` | owner | — | `POST /proofs/:id/unfeature` |
| 10 | `archive` | `VERIFIED`, `FEATURED`, `REJECTED` | `ARCHIVED` | owner, `ADMIN` | — | `POST /proofs/:id/archive` |
| 11 | `restore` | `ARCHIVED` | *pre-archive state* | owner, `ADMIN` | featured limit if returning to `FEATURED` | `POST /proofs/:id/restore` |
| 12 | `delete` | `DRAFT` | *(row removed)* | owner, `ADMIN` | — | `DELETE /proofs/:id` |

**Anything not in this table is `409 PROOF_INVALID_TRANSITION`**, with `details.allowedFrom` naming the legal source states.

### Transitions that deliberately do not exist

| Not allowed | Why |
|---|---|
| `VERIFIED → DRAFT` | a verified proof is a published credential. Editing it would change what a reviewer approved and what a company may already have evaluated |
| `REJECTED → DRAFT` | no cooldown-then-redraft. A rejected proof stays rejected; the builder archives it and creates a new one. Keeps the audit trail honest |
| `SUBMITTED → DRAFT` | withdrawing a submission would let a builder edit while a reviewer is looking at it. Reviewers `release` instead |
| `DRAFT → VERIFIED` | there is no path to verified that does not pass through a human decision |
| any → `FEATURED` except from `VERIFIED` | featuring is a display choice about an already-verified proof |

---

## 4. The submission gate

Evaluated server-side on transition 2. **Every** unmet condition is returned at once.

| Condition | Rule |
|---|---|
| `title` | present, 5–160 characters |
| `summary` | present, 10–280 characters |
| `description` | present, ≥ 50 characters |
| `skillCategoryId` | present, references an active category |
| `skills` | ≥ 1, all active |
| `evidence` | ≥ 1 file or link, all `READY` |

```json
{
  "error": {
    "code": "PROOF_TRANSITION_BLOCKED",
    "message": "This proof is not ready to submit.",
    "details": {
      "unmet": [
        { "field": "description", "rule": "minLength", "expected": 50, "actual": 23 },
        { "field": "evidence",    "rule": "minItems",  "expected": 1,  "actual": 0 }
      ]
    }
  }
}
```

Returning all failures rather than the first is not a nicety: a submit button that fails three times in a row for three different reasons is a broken form.

The gate is `422`, not `409` — the state is right, a precondition is not. See [`../architecture/validation-and-errors.md`](../architecture/validation-and-errors.md) §6.

---

## 5. Side effects

Every transition runs in **one transaction** with its `ProofStatusEvent`. The two can never diverge.

| Transition | Side effects |
|---|---|
| `create` | insert proof · insert `ProofSkill` rows · `ProofStatusEvent(null → DRAFT)` |
| `submit` | set `submittedAt` · increment `submitCount` · clear `reviewerId` · event |
| `claim` | set `reviewerId`, `claimedAt` · event · **conditional update on `status = 'SUBMITTED'`** |
| `release` | clear `reviewerId`, `claimedAt` · event |
| `verify` | set `verifiedAt` · **freeze `slug`** · clear `reviewerId` · insert `ProofReview(VERIFIED)` · create `ProofMetric` if absent · event · audit |
| `requestRevision` | clear `reviewerId` · insert `ProofReview(REVISION_REQUESTED)` · event · audit |
| `reject` | clear `reviewerId` · insert `ProofReview(REJECTED)` · event · audit |
| `feature` | set `featuredAt` · **count check + update at `SERIALIZABLE`** · event |
| `unfeature` | clear `featuredAt` · event |
| `archive` | set `archivedAt` · clear `featuredAt` (freeing a slot) · event |
| `restore` | clear `archivedAt` · read the pre-archive state from the event log · event |
| `delete` | delete proof (cascades to evidence) · `deletePrefix('proofs/{id}/')` **after commit** |

### `claim` is a conditional update

```sql
UPDATE proofs SET status = 'UNDER_REVIEW', reviewer_id = $1, claimed_at = now()
WHERE id = $2 AND status = 'SUBMITTED';
```

Zero rows affected → `409 PROOF_ALREADY_CLAIMED`. Two reviewers pressing "claim" simultaneously cannot both win, and no application-level check-then-act is involved.

### `restore` reads the log

There is no `previousStatus` column. `restore` reads the most recent `ProofStatusEvent` before the archive and returns the proof there. If that state was `FEATURED` and the limit is now full, the proof restores to `VERIFIED` with `meta.downgradedFromFeatured: true` — failing the restore because a slot is full would be worse than downgrading it.

### Storage deletion happens after commit

Never inside the transaction. A rolled-back transaction must not have already destroyed bytes.

---

## 6. Visibility by state

| State | Owner | Any authenticated | Mentor | Claiming reviewer | Admin | Public |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `DRAFT` | ✅ | ❌ | ❌ | n/a | ✅ | ❌ |
| `SUBMITTED` | ✅ | ❌ | ✅ | n/a | ✅ | ❌ |
| `UNDER_REVIEW` | ✅ | ❌ | ❌ | ✅ | ✅ | ❌ |
| `VERIFIED` | ✅ | ✅ | ✅ | n/a | ✅ | ✅ |
| `FEATURED` | ✅ | ✅ | ✅ | n/a | ✅ | ✅ |
| `REVISION_REQUESTED` | ✅ | ❌ | ❌ | n/a | ✅ | ❌ |
| `REJECTED` | ✅ | ❌ | ❌ | n/a | ✅ | ❌ |
| `ARCHIVED` | ✅ | ❌ | ❌ | n/a | ✅ | ❌ |

**Public visibility is `status IN ('VERIFIED','FEATURED')`**, expressed once as a named predicate and used everywhere.

Note the `UNDER_REVIEW` row: a mentor who has **not** claimed the proof cannot read it. Only the claiming reviewer can. The old Firestore rule granted bare `isMentor()` on the proofs read, so every mentor could read every proof including other builders' drafts — that is not ported. See [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-12.

A non-owner requesting a non-public proof gets **`404`, never `403`** — a `403` confirms the proof exists.

---

## 7. A complete journey

```
2026-08-01 09:00  BUILDER   create                    → DRAFT
2026-08-01 09:15  BUILDER   attach 2 files + 1 link
2026-08-01 09:40  BUILDER   submit                    → SUBMITTED      submitCount = 1
2026-08-02 11:20  MENTOR    claim                     → UNDER_REVIEW   reviewer = Priya
2026-08-02 11:55  MENTOR    request revision          → REVISION_REQUESTED
                            "The outcome states a 38% CAC reduction but no evidence
                             shows the baseline. Please attach the before figures."
2026-08-03 16:10  BUILDER   edit + attach 1 file
2026-08-03 16:30  BUILDER   submit                    → SUBMITTED      submitCount = 2
2026-08-04 10:05  MENTOR    claim                     → UNDER_REVIEW   reviewer = Priya
2026-08-04 10:35  MENTOR    verify                    → VERIFIED       slug frozen, now public
2026-08-04 12:00  BUILDER   feature                   → FEATURED       1 of 6 slots
2026-11-20 08:00  BUILDER   archive                   → ARCHIVED       slot freed
2027-02-01 14:00  BUILDER   restore                   → FEATURED       (or VERIFIED if full)
```

Every line is a `ProofStatusEvent` row. `GET /proofs/:id/history` returns exactly this.

---

## 8. Cross-module effects

| Event | Effect elsewhere |
|---|---|
| `verify` | the proof becomes attachable to an application |
| `archive` on an attached proof | the application keeps its **snapshot**; the live link reports `proofAvailable: false` |
| `delete` | impossible for an attached proof — only drafts delete, and a draft cannot be attached. `onDelete: Restrict` is the backstop |

A company evaluating an application never loses the record because a builder changed their mind about a proof. See [`application-pipeline.md`](application-pipeline.md) §6.

---

## 9. Comparison with the old system

| | Old | New |
|---|---|---|
| Statuses declared | 7 | 8 |
| Statuses **actually written** | **5** — `Under Review` and `Verified` were dead values | 8 |
| Transition validation | **none.** `submitProofForReview()` wrote the status with no check — a crafted call could revert a verified proof | table-driven, guarded, `409` on anything illegal |
| Submission gate | none | six conditions, all reported at once |
| Claim | did not exist | conditional update, single-holder guaranteed |
| Decision provenance | none — only a `reviewNotes` string on the proof | `ProofReview` row per decision |
| Transition history | none | `ProofStatusEvent` per transition, in the same transaction |
| Featured / archived | did not exist | states 8 and 9 |
| Parallel status field | `badge` (`VerificationBadge = string`), written separately and able to disagree with `status` | **removed** |
| Public gate | `status == 'Published'` in a Firestore rule | `status IN ('VERIFIED','FEATURED')` as one named predicate |

The dropped machinery — `ai_reviewing`, `source_flow`, `verification_type`, confidence thresholds, auto-publish, the 3-attempt escalation counter, SLA timers, and the `AI Verified` / `Mentor Verified` badge split — came from PRD v1.2 and is superseded. See C-01.

---

## 10. Test checklist

Every ticket touching the lifecycle must cover:

- [ ] each of the 12 transitions succeeds from every legal source state
- [ ] each transition is rejected with `409` from **every** illegal source state
- [ ] the submission gate returns **all** unmet conditions, not the first
- [ ] two concurrent claims: one `200`, one `409`
- [ ] a revision request with a 19-character reason is `422`
- [ ] the owner cannot reach `VERIFIED` or `FEATURED` by any endpoint or payload
- [ ] `PATCH /proofs/:id` with `{"status": "VERIFIED"}` is `422` (`.strict()` rejects the unknown key)
- [ ] featuring a 7th proof is `422` naming the limit
- [ ] archive frees a featured slot
- [ ] restore returns to the pre-archive state read from the event log
- [ ] restore downgrades to `VERIFIED` when the featured limit is full, with `meta.downgradedFromFeatured`
- [ ] every transition writes exactly one `ProofStatusEvent` in the same transaction
- [ ] a rolled-back transition writes no event
- [ ] a non-owner reading a non-public proof gets `404`, not `403`
- [ ] an unclaimed mentor cannot read an `UNDER_REVIEW` proof
- [ ] `slug` is immutable after `verify`
- [ ] the exported `PROOF_TRANSITIONS` table matches §3 of this document exactly
