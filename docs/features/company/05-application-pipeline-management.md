# Feature — Application and Pipeline Management

**Requirements:** `CO-23`, `CO-24`, `CO-25`, `CO-26`, `CO-27`
**Tickets:** `120`, `121`, `122`, `123`
**API:** [`../../api/applications.md`](../../api/applications.md) · **Full state machine:** [`../../workflows/application-pipeline.md`](../../workflows/application-pipeline.md)

---

## What it does

The nine-stage journey from application to hire, from both sides: the company working its pipeline, and the builder watching their own status. This is where the platform's two halves — verified proof, and real hiring — actually meet.

Entirely greenfield, and the **only place the two modules touch**. Everything else in the module inventory is independent.

---

## Applying

A builder applies to a `PUBLISHED`, not-past-deadline opportunity, at a company they don't work for, at most once (`(opportunityId, builderId)` uniqueness enforced by the database, not a pre-check). They may attach up to 5 proofs, each of which must be `VERIFIED` or `FEATURED` **and owned by them** — checked at attach time, not trusted from the client.

Application, stage event, and proof-attachment snapshots are created in one transaction.

---

## Nine stages, verbatim from v2

```
APPLIED → PROOF_REVIEW → QUALIFIED → SHORTLISTED → ASSESSMENT → INTERVIEW → OFFER → HIRED
                                                                                        ↘
                                                                                     REJECTED (from any active stage)
```

### Movement rules

| Direction | Rule |
|---|---|
| Forward | may skip any number of stages in one call — `APPLIED → SHORTLISTED` directly is one event with both endpoints, not a synthesised chain |
| Backward | **exactly one ordinal at a time**, note required, audited |
| `HIRED` | reachable only from `OFFER` |
| `HIRED`/`REJECTED` | terminal — no further transitions |

**Why backward is capped at one step:** mis-clicks happen, and a pipeline with zero undo turns a fat-fingered stage change into a false rejection with no recovery. But unbounded backward movement would make the stage history meaningless — a candidate could end up showing as "interviewed" before they "applied." One step, mandatory note, full audit trail: enough to correct a mistake, not enough to rewrite history.

**Why `INTERVIEW` and `OFFER` need no `Interview`/`Offer` entities:** these are pipeline *stages*, not scheduled events or generated documents. An application can sit at `INTERVIEW` with zero rows in any interview-scheduling table — that table doesn't exist in this module's scope. Interview scheduling and offer-letter generation are deliberately separate future modules built *on top of* the stage a candidate is already at.

---

## The three-note separation

This is the most security-sensitive design decision in the module, so it's structural rather than convention:

| Field | Company sees | Applicant sees |
|---|:-:|:-:|
| `internalNote` | ✅ | **never** |
| `rejectionReason` | ✅ | **never** |
| `candidateMessage` | ✅ | ✅ |

Three separate database columns, not one column with an `isPublic` flag. A flag that's set wrongly once leaks an internal note straight to the candidate it was written about. A separate column *can't* leak that way — the applicant-facing mapper simply never reads `internalNote` or `rejectionReason`, so there's no code path for the leak to travel through.

This split is also what lets a company be **honest internally and considerate externally** without contradiction: "the proofs don't show deep enough distributed-systems experience for this role" is useful internal reasoning; "thank you for applying, we've decided not to move forward" is what the candidate actually needs to hear.

---

## The module seam: attached proofs

An application module function — `getAttachableProof(proofId, ownerId)` — is the *only* place this module touches the Proof module. See [`../../architecture/backend-overview.md`](../../architecture/backend-overview.md) §5.

Each attachment stores a **snapshot** (`snapshotTitle`, `snapshotSummary`, `snapshotSlug`, `snapshotVerifiedAt`) alongside the live FK. This means:

- if the builder later archives the proof, the company still sees exactly what was submitted (with `proofAvailable: false` on the live link);
- if the proof is re-verified with different content, the company sees the version that was actually attached, not a moving target;
- a proof attached to a live application can never be hard-deleted (`onDelete: Restrict`) — though in practice this rarely triggers, since only `DRAFT` proofs are deletable and a draft can never be attached in the first place.

Attachments are only mutable through `PROOF_REVIEW` — after that, the evidence set freezes. A candidate can't swap out weaker proofs for stronger ones once a company has started evaluating what was actually submitted.

---

## Views: one endpoint per audience, filters do the rest

Every v2 nav page — on both the Company and Proof Builder dashboards — collapses to one endpoint plus a query parameter. No per-page resource exists anywhere.

| Audience | v2 page | Query |
|---|---|---|
| Company | All Applicants | *(none)* |
| Company | New Applications | `stage=APPLIED&appliedAfter=<7d>` |
| Company | Proof Submitted | `hasProofs=true` |
| Company | Applied…Rejected (9 pages) | `stage=<STAGE>` |
| Builder | All / Submitted / Proof Review / … | `stage=<STAGE>` |
| Builder | Outcome | `outcome=HIRED\|REJECTED` |

Stage **counts** (the v2 *Pipeline Snapshot* widget) are a dedicated `GROUP BY` endpoint, not a client-side reduction over a fully-fetched list — a company with 5,000 applications on one role needs this to stay fast, and always returns all nine keys (zeros included) so the UI never has to guess whether a missing key means zero or an error.

---

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a builder | applies twice to the same opportunity | second attempt `409`, enforced by the DB constraint even under a race |
| AC-2 | a member of Company X | applies to Company X's own opportunity | `403 CANNOT_APPLY_TO_OWN_COMPANY` |
| AC-3 | an application at `APPLIED` | moved directly to `SHORTLISTED` | one stage event records `APPLIED → SHORTLISTED`; no synthesised intermediate events |
| AC-4 | an application at `INTERVIEW` | moved back to `SHORTLISTED` with a note | succeeds, audited |
| AC-5 | that same application | moved back to `APPLIED` (two steps) | `409 APPLICATION_BACKWARD_STEP_INVALID` |
| AC-6 | an application at `HIRED` | any further stage change is attempted | `409 APPLICATION_TERMINAL` |
| AC-7 | a rejection | submitted with a 10-character reason | `422 REJECTION_REASON_REQUIRED` |
| AC-8 | a rejection with `rejectionReason` set | the applicant views their own application | the field is absent from the response entirely |
| AC-9 | an application with an attached proof, later archived by the builder | the company views it | snapshot fields render intact; `proofAvailable: false` |
| AC-10 | an application past `PROOF_REVIEW` | detaching a proof is attempted | `409 PROOF_ATTACHMENTS_FROZEN` |
| AC-11 | a `HIRING_MANAGER` not named on the opportunity | attempts any stage move | `403` |
| AC-12 | an opportunity with 5,000 applications | stage-counts requested | all 9 stage keys present, zeros included, single query |
| AC-13 | a bulk-stage request over 40 applications, one of which is already `HIRED` | submitted | 39 succeed, 1 reported failed — not an all-or-nothing rollback |

---

## Out of scope

Interview scheduling/calendar integration · offer letter generation/e-signature · automated candidate scoring/ranking · candidate-initiated stage-change requests · SLA timers on pipeline stages.
