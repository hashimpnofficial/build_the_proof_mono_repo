# Workflow — Application Pipeline

The nine-stage hiring pipeline: stages, movement rules, guards, side effects.

Stage names are verbatim from v2 *Company Dashboard > Pipeline*. This is the **authoritative** description; `modules/application/application.state.ts` is asserted against it by test.

---

## 1. Stages

| Ordinal | Stage | Meaning | Active | Terminal |
|---:|---|---|:-:|:-:|
| 0 | `APPLIED` | application received | ✅ | — |
| 1 | `PROOF_REVIEW` | proof / portfolio being evaluated | ✅ | — |
| 2 | `QUALIFIED` | passed screening | ✅ | — |
| 3 | `SHORTLISTED` | advanced to a shortlist | ✅ | — |
| 4 | `ASSESSMENT` | skills test or assignment issued | ✅ | — |
| 5 | `INTERVIEW` | interview scheduled or completed | ✅ | — |
| 6 | `OFFER` | offer extended | ✅ | — |
| 7 | `HIRED` | offer accepted, hire finalised | — | ✅ |
| — | `REJECTED` | declined at any point | — | ✅ |

Ordinals are what make "forward", "backward" and "one step" precise. `REJECTED` has no ordinal — it is reachable from any active stage, not from a position in the sequence.

### `INTERVIEW` and `OFFER` are stages, not entities

There is no `Interview` or `Offer` table in this module. An application sits at `INTERVIEW` without any scheduling record existing, and at `OFFER` without any document existing. Scheduling and offer letters are separate modules; this is a deliberate seam that lets the pipeline ship without them. See [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-03.

---

## 2. Diagram

```
                             forward: may skip any number of stages
        ┌───────────────────────────────────────────────────────────────┐
        │                                                               ▼
   ┌─────────┐   ┌──────────────┐   ┌───────────┐   ┌─────────────┐   ┌────────────┐
   │ APPLIED │──▶│ PROOF_REVIEW │──▶│ QUALIFIED │──▶│ SHORTLISTED │──▶│ ASSESSMENT │──┐
   └────┬────┘   └──────┬───────┘   └─────┬─────┘   └──────┬──────┘   └─────┬──────┘  │
        │               │                 │                │                │         │
        │        ◀──────┴────────◀────────┴───────◀────────┴────────◀───────┘         │
        │           backward: exactly one ordinal at a time, note required            │
        │                                                                             ▼
        │                                          ┌───────────┐   ┌───────┐   ┌───────────┐
        │                                          │ INTERVIEW │──▶│ OFFER │──▶│   HIRED   │
        │                                          └─────┬─────┘   └───┬───┘   └───────────┘
        │                                                │             │        (terminal)
        │                                                │             │
        └────────────────────────┬───────────────────────┴─────────────┘
                                 ▼
                          ┌──────────┐
                          │ REJECTED │   reachable from any active stage
                          └──────────┘   (terminal)

   withdraw: the applicant sets withdrawnAt from any active stage;
             the application leaves the pipeline entirely.
```

---

## 3. Transition table

| # | Action | From | To | Actor | Guard | Endpoint |
|---:|---|---|---|---|---|---|
| 1 | `apply` | — | `APPLIED` | `BUILDER` | §4 | `POST /opportunities/:id/applications` |
| 2 | `advance` | any active | any higher-ordinal active stage | `RECRUITER`, named `HIRING_MANAGER` | not terminal, not withdrawn, opportunity not archived | `POST /applications/:id/stage` |
| 3 | `stepBack` | any active | **exactly one ordinal lower** | `RECRUITER`, named `HIRING_MANAGER` | note required | `POST /applications/:id/stage` |
| 4 | `hire` | `OFFER` **only** | `HIRED` | `RECRUITER`, named `HIRING_MANAGER` | — | `POST /applications/:id/stage` |
| 5 | `reject` | any active | `REJECTED` | `RECRUITER`, named `HIRING_MANAGER` | reason ≥ 20 chars | `POST /applications/:id/reject` |
| 6 | `withdraw` | any active | *(leaves the pipeline)* | applicant | — | `POST /applications/:id/withdraw` |

**Anything else is `409`.**

### Movement rules in full

| Rule | Detail | Error when violated |
|---|---|---|
| **Forward skipping** | allowed, any distance. `APPLIED → SHORTLISTED` is legal and is **one event recording both endpoints** | — |
| **Backward** | exactly one ordinal. `INTERVIEW → SHORTLISTED` is legal; `INTERVIEW → APPLIED` is not | `409 APPLICATION_BACKWARD_STEP_INVALID` |
| **Backward note** | mandatory | `422 STAGE_NOTE_REQUIRED` |
| **`HIRED`** | only from `OFFER` | `409 APPLICATION_INVALID_TRANSITION` |
| **Terminal** | no transition out of `HIRED` or `REJECTED` | `409 APPLICATION_TERMINAL` |
| **Withdrawn** | no transition at all | `409 APPLICATION_INVALID_TRANSITION` |
| **Same stage** | a no-op is an error, not a silent success | `409 APPLICATION_INVALID_TRANSITION` |
| **Archived opportunity** | read-only | `409 OPPORTUNITY_INVALID_TRANSITION` |

### Why backward is one step, and why it exists at all

Mis-clicks happen, and a pipeline with no undo produces false rejections that nobody can correct. But unbounded backward movement makes the stage history meaningless — a candidate could appear to have been interviewed before they applied.

One step, with a mandatory note, and every instance audited. It is a correction mechanism, not a workflow.

### Why `HIRED` only from `OFFER`

A hire is the acceptance of an offer. `INTERVIEW → HIRED` would mean an offer that was never recorded, which breaks the funnel every hiring metric is computed from.

### Why terminal is terminal

Reopening a `REJECTED` or `HIRED` application would make the stage history unreadable — the candidate would show as rejected and then interviewing. If a rejected candidate is reconsidered, they apply again, or the company creates a fresh application. The record stays honest.

---

## 4. Application guards

Evaluated on transition 1.

| Guard | Failure |
|---|---|
| Platform role is `BUILDER` | `403 FORBIDDEN` |
| Opportunity is `PUBLISHED` | `409 APPLICATION_CLOSED` |
| Deadline in the future or absent | `409 APPLICATION_CLOSED` — `details.reason = "deadline_passed"` |
| Company is `VERIFIED` and not suspended | `404` — the opportunity is not publicly visible |
| No existing application | `409 APPLICATION_ALREADY_EXISTS` |
| Applicant is not a member of the hiring company | `403 CANNOT_APPLY_TO_OWN_COMPANY` |
| ≤ 5 attached proofs | `422 PROOF_ATTACHMENT_LIMIT_REACHED` |
| Each proof is owned by the applicant | `403 PROOF_NOT_OWNED_BY_APPLICANT` |
| Each proof is `VERIFIED` or `FEATURED` | `422 PROOF_NOT_ATTACHABLE` |

Uniqueness is enforced by the `(opportunityId, builderId)` **constraint**, not by a pre-check. Two simultaneous applications cannot both succeed.

---

## 5. Side effects

Every transition runs in **one transaction** with its `ApplicationStageEvent`.

| Transition | Side effects |
|---|---|
| `apply` | insert application at `APPLIED` · insert `ApplicationProof` rows with snapshots · `ApplicationStageEvent(null → APPLIED)` · audit |
| `advance` / `stepBack` | update `stage`, `stageChangedAt` · set `candidateMessage` if supplied · event · audit |
| `hire` | as above · audit action `application.hired` |
| `reject` | update `stage`, `stageChangedAt` · set `rejectionReason` (internal) · set `candidateMessage` if supplied · event · audit |
| `withdraw` | set `withdrawnAt` · event (`<stage> → <stage>`, note `withdrawn`) · audit |

### Optimistic concurrency

`POST /applications/:id/stage` accepts `expectedUpdatedAt`. A stale value is `409 CONCURRENT_MODIFICATION`.

Two recruiters working the same board is the normal case, not an edge case: one moves a candidate to `INTERVIEW` while the other rejects them. Without the token, the second write silently wins. With it, the second recruiter is told to look again.

### The denormalized `stage`

`applications.stage` is a denormalization of the latest `application_stage_events.to_stage`, kept for query performance — the pipeline board and stage counts would otherwise need a correlated subquery per row.

They are written in the same transaction, and a consistency check between them is part of the test suite:

```sql
SELECT a.id FROM applications a
JOIN LATERAL (
  SELECT to_stage FROM application_stage_events e
  WHERE e.application_id = a.id ORDER BY e.created_at DESC LIMIT 1
) latest ON true
WHERE a.stage <> latest.to_stage;   -- must return zero rows
```

---

## 6. Attached proofs

### Freeze rule

| Stage | Attach / detach |
|---|:-:|
| `APPLIED` | ✅ |
| `PROOF_REVIEW` | ✅ |
| everything else | ❌ `409 PROOF_ATTACHMENTS_FROZEN` |

A candidate cannot swap their evidence after a company has evaluated it. Before `PROOF_REVIEW` the company has not looked; after it, the evidence set is part of the record.

### The snapshot

`ApplicationProof` stores `snapshotTitle`, `snapshotSummary`, `snapshotSlug` and `snapshotVerifiedAt` alongside the foreign key.

| What happens to the proof | What the company sees |
|---|---|
| Nothing | the snapshot, plus a live link (`proofAvailable: true`) |
| Archived by the builder | the snapshot, no live link (`proofAvailable: false`) |
| Re-verified with different content | the **snapshot as submitted**, plus a link to the current version |
| Deleted | impossible — only drafts delete, and a draft cannot be attached. `onDelete: Restrict` is the backstop |

The company always sees what was actually submitted. A builder cannot retroactively change the evidence a hiring decision was made on, and cannot erase it either.

---

## 7. Visibility

| Field | Company | Applicant |
|---|:-:|:-:|
| `stage`, `stageChangedAt` | ✅ | ✅ |
| `coverNote` | ✅ | ✅ |
| attached proofs | ✅ | ✅ |
| `candidateMessage` | ✅ | ✅ |
| **`internalNote`** | ✅ | **❌** |
| **`rejectionReason`** | ✅ | **❌** |
| **stage-event `note`** | ✅ | **❌** |
| other applicants | ✅ | **❌** |
| stage counts | ✅ | **❌** |
| hiring manager identity | ✅ | **❌** |
| applicant email / phone | **❌** | ✅ |

### Three separate columns, not one plus a flag

`internalNote`, `rejectionReason` and `candidateMessage` are distinct columns. A single field with an `isPublic` flag would leak an internal note the first time the flag was set wrongly — and the note is exactly the field that must never leak.

The applicant's mapper does not read the internal columns at all, so the leak is not merely unlikely; it is unreachable.

### An honest internal reason is the point

A rejection reason that is safe to send verbatim is usually too vague to be useful internally. Separating them lets a company be candid in its own record and considerate in its message, which is what makes a pipeline auditable and a hiring process improvable.

---

## 8. Views

Every v2 nav page is one endpoint with a filter.

### Company side — `GET /companies/:id/applications`

| v2 page | Query |
|---|---|
| Candidates > All Applicants | *(no filter)* |
| Candidates > New Applications | `?stage=APPLIED&appliedAfter=<7d ago>` |
| Candidates > Proof Submitted | `?hasProofs=true` |
| Pipeline > Applied … Rejected (9 pages) | `?stage=<STAGE>` |
| Dashboard > Pipeline Snapshot | `GET …/applications/stage-counts` |

### Builder side — `GET /applications`

| v2 page | Query |
|---|---|
| All Applications | *(no filter)* |
| Submitted | `?stage=APPLIED` |
| Proof Review | `?stage=PROOF_REVIEW` |
| Qualified / Shortlisted / Assessment / Interview | `?stage=<STAGE>` |
| Outcome | `?outcome=HIRED` or `?outcome=REJECTED` |

---

## 9. A complete journey

```
2026-08-06 10:30  BUILDER    apply, 2 proofs attached   → APPLIED
2026-08-07 15:20  RECRUITER  advance                    → PROOF_REVIEW
2026-08-07 16:00  RECRUITER  advance                    → QUALIFIED
                             note: "Proofs cover the reliability work directly."
2026-08-09 11:00  RECRUITER  advance                    → SHORTLISTED
                             candidateMessage: "We'd like to move you to a technical conversation."
2026-08-12 09:30  RECRUITER  advance                    → ASSESSMENT
2026-08-15 14:00  HIRING_MGR advance                    → INTERVIEW
2026-08-18 10:00  HIRING_MGR stepBack                   → ASSESSMENT
                             note: "Moved too early — the take-home is still outstanding."
2026-08-22 11:00  HIRING_MGR advance                    → INTERVIEW
2026-08-26 16:45  RECRUITER  advance                    → OFFER
2026-09-02 09:00  RECRUITER  advance                    → HIRED
```

Eleven `ApplicationStageEvent` rows, including the correction. `GET /applications/:id/history` returns exactly this.

---

## 10. Test checklist

- [ ] each forward transition succeeds, including multi-stage skips
- [ ] a skip writes **one** event with both endpoints, not a chain
- [ ] a one-ordinal backward step succeeds with a note
- [ ] a one-ordinal backward step **without** a note is `422`
- [ ] a two-ordinal backward step is `409`
- [ ] `HIRED` from anything but `OFFER` is `409`
- [ ] any transition out of `HIRED` or `REJECTED` is `409`
- [ ] a same-stage transition is `409`, not a silent success
- [ ] rejection with a 19-character reason is `422`
- [ ] a withdrawn application accepts no transition and is excluded from stage counts
- [ ] a stale `expectedUpdatedAt` is `409`
- [ ] a `VIEWER` attempting any transition is `403`
- [ ] a `HIRING_MANAGER` on an unmanaged opportunity is `403`
- [ ] a second application to the same opportunity is `409`
- [ ] a company member applying to their own company is `403`
- [ ] attaching a `DRAFT` proof is `422`
- [ ] attaching another builder's proof is `403`
- [ ] attaching past `PROOF_REVIEW` is `409`
- [ ] archiving an attached proof leaves the snapshot intact with `proofAvailable: false`
- [ ] the applicant's response contains no `internalNote`, no `rejectionReason`, no event `note`
- [ ] `stage-counts` returns **all nine** keys, zeros included
- [ ] `applications.stage` matches the latest event for every row
- [ ] bulk-stage returns per-item results and does not roll back successes
- [ ] the exported `APPLICATION_TRANSITIONS` table matches §3 exactly
