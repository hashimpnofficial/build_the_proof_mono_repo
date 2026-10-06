# Ticket 120 — Application Create

**Complexity:** M · **Order:** 30 · **Dependencies:** `112`, `203`

---

## Objective

The apply action, including proof attachment — **the first ticket requiring both branches**, and the only place the Proof Builder and Company modules meet. Feature spec: [`../features/company/05-application-pipeline-management.md`](../features/company/05-application-pipeline-management.md).

## Scope

**In:** `applications`, `application_proofs` tables; `POST /opportunities/:opportunityId/applications`; attach/detach proof endpoints; the snapshot-on-attach design; the module seam function.

**Out:** stage transitions beyond the initial `APPLIED` (`121`); the list/view endpoints for either audience (`122`/`123`).

## Dependencies

`112` (a published opportunity to apply to), `203` (proofs must be verifiable — this ticket calls `getAttachableProof()`, which the Proof module exposes as of `203`).

## Backend tasks

1. `modules/application/` — full seven-file structure.
2. **The module seam**: `application.service.ts` calls exactly one function from the proof module —
   ```ts
   getAttachableProof(proofId: string, ownerId: string): Promise<{ id, title, summary, slug, verifiedAt }>
   ```
   — never queries the `Proof` table directly. This keeps the seam one function wide per [`../architecture/backend-overview.md`](../architecture/backend-overview.md) §5.
3. `POST /opportunities/:opportunityId/applications`: guards in order — platform role `BUILDER`; opportunity `PUBLISHED` and deadline not passed; company `VERIFIED`/not suspended (else `404`, not `409` — an unpublishable opportunity isn't publicly visible in the first place); not already applied (`(opportunityId, builderId)` unique constraint, not a pre-check); not a member of the hiring company; each `proofId` owned by the applicant and `VERIFIED`/`FEATURED`.
4. One transaction: create the application at `APPLIED`, one `ApplicationStageEvent(null → APPLIED)`, one `ApplicationProof` row per attached proof **with a snapshot** (`snapshotTitle`, `snapshotSummary`, `snapshotSlug`, `snapshotVerifiedAt`).
5. `POST /applications/:id/proofs` / `DELETE /applications/:id/proofs/:attachmentId`: allowed only while the application is at `APPLIED` or `PROOF_REVIEW` (`409 PROOF_ATTACHMENTS_FROZEN` after).
6. `POST /applications/:id/withdraw`: sets `withdrawnAt`; not allowed from `HIRED`/`REJECTED`.

## Database tasks

Migrations `16_application_core` and `17_application_proofs` per [`../database/migrations.md`](../database/migrations.md) §2 — `applications` (unique `(opportunityId, builderId)`), `application_stage_events`, `ApplicationStage` enum, `application_proofs` (unique `(applicationId, proofId)`, `onDelete: Restrict` on the proof FK).

## API tasks

`POST /opportunities/:opportunityId/applications`, `POST /applications/:id/proofs`, `DELETE /applications/:id/proofs/:attachmentId`, `POST /applications/:id/withdraw` — [`../api/applications.md`](../api/applications.md) §1.

## Validation rules

VR-106 through VR-113: coverNote ≤2000, proofIds ≤5 no duplicates, ownership+status checks on each proof, uniqueness, deadline/status guards.

## Acceptance criteria

Full list from [`../features/company/05-application-pipeline-management.md`](../features/company/05-application-pipeline-management.md) §"Applying"/"seam", notably:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a builder | applies twice to the same opportunity | second attempt `409`, enforced by the DB constraint even under a race — not a pre-check that could lose a race |
| AC-2 | a member of Company X | applies to Company X's own opportunity | `403 CANNOT_APPLY_TO_OWN_COMPANY` |
| AC-3 | a builder attaching another builder's verified proof | attempted | `403 PROOF_NOT_OWNED_BY_APPLICANT` |
| AC-4 | a builder attaching their own `DRAFT` proof | attempted | `422 PROOF_NOT_ATTACHABLE` |
| AC-5 | an attached proof, later archived by the builder | the company views the application (once `122` exists) | the snapshot renders intact with `proofAvailable: false` |
| AC-6 | an application past `PROOF_REVIEW` (once `121` exists to move it there) | proof detachment attempted | `409 PROOF_ATTACHMENTS_FROZEN` |
| AC-7 | a `DRAFT` proof, which by rule can never be attached | verified — draft proofs cannot exist in an attachable application in the first place | the `Restrict` FK is never actually tested by normal flow, since only draft proofs are deletable and drafts can't be attached — confirm this invariant holds by test, not by inspection |

## Notes for the implementer

This is the ticket where a design flaw in either branch becomes visible fastest — if `getAttachableProof()` needs anything beyond `{id, title, summary, slug, verifiedAt}`, that's a signal the seam was drawn in the wrong place. Resist the urge to widen it; if more proof data is genuinely needed here, that's a documented decision, not a quiet expansion of the interface.
