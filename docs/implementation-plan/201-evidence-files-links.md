# Ticket 201 — Evidence Files & Links

**Complexity:** M · **Order:** 11 · **Dependencies:** `200`, `004`

---

## Objective

Attach files and links to a proof as one unified, ordered evidence list. Feature spec: [`../features/proof-builder/01-proof-authoring.md`](../features/proof-builder/01-proof-authoring.md) "Evidence".

Fixes the old `proofId = "draft"` path-collision bug and the complete absence of MIME verification.

## Scope

**In:** `proof_files` table (both `FILE` and `LINK` kinds), the upload-url/complete wrapper over `004`'s primitives, link attachment, reordering, deletion.

**Out:** the storage primitives themselves (`004`).

## Dependencies

`200` (a proof must exist — evidence attachment requires a real proof ID, structurally preventing the old collision bug), `004` (presigned upload flow).

## Backend tasks

1. `POST /proofs/:id/files/upload-url`: purpose `PROOF_EVIDENCE`, wraps `004`'s `createPresignedUpload()`. Guards: proof editable state, MIME allowlist, per-file 25MB, per-proof 100MB total (`422 PROOF_STORAGE_QUOTA_EXCEEDED` with current/limit), ≤20 evidence items (`422 PROOF_EVIDENCE_LIMIT_REACHED`).
2. `POST /proofs/:id/files/:objectId/complete`: wraps `004`'s `complete()` — magic-byte verification is `004`'s job; this endpoint's job is linking the now-`READY` object to a `proof_files` row.
3. `POST /proofs/:id/links`: `https`-only URL validation (rejects `http:`/`javascript:`/`data:`/`file:`), optional label.
4. `DELETE /proofs/:id/files/:fileId`: editable states only; for `kind=FILE`, deletes the underlying `StorageObject` too (after transaction commit).
5. `PATCH /proofs/:id/files/order`: accepts the full ordered ID list — a partial list is `422` (must contain every evidence ID for the proof exactly once).

## Database tasks

Migration `07_proof_evidence` per [`../database/migrations.md`](../database/migrations.md) §2 — `proof_files` table, `ProofFileKind` enum. Raw SQL CHECK constraint (§4.3): `proof_files_kind_shape` — `kind=FILE` requires `objectId` set and `url` null, `kind=LINK` requires the reverse.

## API tasks

`POST /proofs/:id/files/upload-url`, `POST /proofs/:id/files/:objectId/complete`, `POST /proofs/:id/links`, `DELETE /proofs/:id/files/:fileId`, `PATCH /proofs/:id/files/order` — [`../api/proofs.md`](../api/proofs.md) §2.

## Validation rules

VR-20 through VR-28 from [`../validation-rules.md`](../validation-rules.md): evidence count ≤20, filename/mimeType/sizeBytes bounds, magic-byte match (via `004`), link URL https-only, label ≤120.

## Acceptance criteria

AC-11 through AC-19 from [`../features/proof-builder/01-proof-authoring.md`](../features/proof-builder/01-proof-authoring.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a 26MB file | upload requested | `413 FILE_TOO_LARGE` |
| AC-2 | a proof already at 95MB | a 10MB file requested | `422 PROOF_STORAGE_QUOTA_EXCEEDED` |
| AC-3 | a proof with 20 evidence items | a 21st attached | `422 PROOF_EVIDENCE_LIMIT_REACHED` |
| AC-4 | a link with scheme `javascript:` | attached | `422` |
| AC-5 | two proofs by the same builder, each uploading `report.pdf` | both complete | both exist at distinct server-generated keys — neither overwrites the other, unlike the old `proofs/{uid}/draft/` bug |
| AC-6 | evidence in arbitrary order | reordered | new order persists; a partial ID list is `422` |
| AC-7 | a `VERIFIED` proof (test via directly-seeded fixture) | evidence attachment attempted | `409 PROOF_NOT_EDITABLE` |

## Notes for the implementer

This ticket is a thin wrapper over `004` for everything storage-related — resist the temptation to reimplement MIME checking or presigning here. Its own logic is entirely about the proof-evidence *relationship*: ordering, limits, and the editable-state gate.
