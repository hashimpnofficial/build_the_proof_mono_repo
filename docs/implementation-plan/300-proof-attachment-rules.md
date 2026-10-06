# Ticket 300 — Proof-Attachment Rules on Applications

**Complexity:** M · **Order:** 34 · **Dependencies:** `120`, `203`

---

## Objective

Harden and fully test the module seam now that both the Company and Proof branches are complete end-to-end. This ticket doesn't add new endpoints — `120` already implements attach/detach — it closes the gap between "the seam works" and "the seam is provably correct under every edge case now that the full system exists around it."

## Scope

**In:** end-to-end integration tests spanning both modules; re-verification of every guard in `120` now that `203`'s full reviewer workflow and `204`'s featured/archived states exist to test against; the snapshot-staleness behavior under every proof lifecycle transition.

**Out:** any new endpoint. This is a hardening/verification ticket, not a feature ticket.

## Dependencies

`120` (application creation with proof attachment) and `203` (the full proof review lifecycle) — both branches must be **complete**, not just the minimum slice each needed to unblock the other.

## Backend tasks

1. Re-run and extend `120`'s attachment guard tests against every proof status now reachable via `203`/`204`: `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `VERIFIED`, `REVISION_REQUESTED`, `REJECTED`, `FEATURED`, `ARCHIVED` — confirm attachment succeeds **only** for `VERIFIED`/`FEATURED` and fails cleanly for all six others, each with the correct error code.
2. Test the full snapshot lifecycle: attach while `VERIFIED` → proof later `archive`d (via `204`) → confirm the application's snapshot is unchanged and `proofAvailable: false` is correctly derived at read time (via `getAttachableProof`'s absence, or a parallel read-only check — do not add a second mutation path).
3. Test proof **re-verification** with different content (a hypothetical future edit-after-archive-then-resubmit path, if the lifecycle allows it — confirm against `../workflows/proof-lifecycle.md` whether this is even reachable, and document the finding either way): does the snapshot correctly continue to reflect what was originally attached?
4. Confirm the `onDelete: Restrict` FK on `ApplicationProof.proofId` is actually unreachable in normal operation (only `DRAFT` proofs are deletable, and a `DRAFT` proof can never be attached) — write the test that tries to violate this via direct repository manipulation to confirm the constraint holds as a backstop, not just that the application layer prevents it.
5. Confirm `PROOF_ATTACHMENTS_FROZEN` fires correctly across every stage from `PROOF_REVIEW` onward, now that `121`'s full nine-stage pipeline exists to test against (not just the `APPLIED`/`PROOF_REVIEW` boundary `120` alone could exercise).

## Database tasks

None — no schema changes. This ticket is test coverage against the existing schema from `120`.

## API tasks

None — no new or changed endpoints.

## Validation rules

None new — re-verification of VR-107 through VR-110 under full system conditions.

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | proofs at all 8 statuses | attachment attempted for each | only `VERIFIED`/`FEATURED` succeed; each of the other 6 fails with `422 PROOF_NOT_ATTACHABLE` |
| AC-2 | an attached, `VERIFIED` proof | later moved to `FEATURED` via `204` | the application's snapshot is unaffected — snapshots are frozen at attach time, not live-updated by unrelated status changes |
| AC-3 | an attached proof | archived via `204` | `proofAvailable: false` on read, snapshot fields unchanged |
| AC-4 | an application at every one of the 9 pipeline stages | attach/detach attempted at each | succeeds only at `APPLIED`/`PROOF_REVIEW`, fails with `409 PROOF_ATTACHMENTS_FROZEN` everywhere else |
| AC-5 | a direct repository-level attempt to delete a proof referenced by an `ApplicationProof` row | executed, bypassing the service layer | the database `Restrict` constraint rejects it — proving the backstop, not just the application-layer guard |

## Notes for the implementer

This ticket exists because `120` was necessarily built with only a partial view of both modules (it's the ticket where they first meet). Once both branches are fully built, re-test the seam against the *complete* state space, not the state space that existed when `120` was written. If any gap is found, the fix belongs in `120`'s or `203`'s module (wherever the responsibility actually lives), not bolted on here — this ticket's job is to find gaps, not patch around them.
