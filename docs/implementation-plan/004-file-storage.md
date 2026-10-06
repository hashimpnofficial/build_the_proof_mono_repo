# Ticket 004 — File Storage

**Complexity:** M · **Order:** 5 · **Dependencies:** `001`, `003`

---

## Objective

Replace Firebase Storage with an S3-compatible object store behind a swappable `StorageService`: presigned uploads, server-side verification, signed reads, key conventions. Full design: [`../architecture/file-storage.md`](../architecture/file-storage.md).

Fixes four defects in the old system: no MIME restriction anywhere, the `proofId = "draft"` path-collision bug, file size stored as a display string, and public read on unpublished evidence.

## Scope

**In:** the `StorageService` interface, S3 and local drivers, `storage_objects` table, the generic upload-url/complete/read-url/delete endpoints, the orphan sweep job.

**Out:** the per-resource upload-url endpoints that wrap this (those ship with their owning module — e.g. `POST /proofs/:id/files/upload-url` ships in `201`). This ticket provides the primitives `201`, `212`, `101`, `105` all call.

## Dependencies

`001` (uploader must be an authenticated user), `003` (validation contract).

## Backend tasks

1. `lib/storage/storage.service.ts` — the interface from [`../architecture/file-storage.md`](../architecture/file-storage.md) §2.
2. `lib/storage/s3.driver.ts` — `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`. Must work against AWS S3, MinIO, and R2 via `S3_FORCE_PATH_STYLE`.
3. `lib/storage/local.driver.ts` — dev/CI only. `config/env.ts` (from `000`) must **refuse** `STORAGE_DRIVER=local` when `NODE_ENV=production`.
4. Server-generated key convention per §3: `{entity}/{entityId}/{purpose}/{objectId}.{ext}` — never a client-supplied filename in the path.
5. Two-step flow: `createPresignedUpload()` → client `PUT`s directly to storage → `complete()` does `HEAD` (size check) + `readRange(4096)` + magic-byte inspection via the `file-type` package against the purpose's MIME allowlist.
6. `modules/file/` — the generic `GET /files/:objectId/url` and `DELETE /files/:objectId` endpoints, with the visibility-rule table from [`../architecture/file-storage.md`](../architecture/file-storage.md) §6 evaluated at issue time (not baked into a bucket policy).
7. Orphan sweep: `node-cron`, every 15 minutes, deletes `StorageObject` rows `PENDING` for > 60 minutes plus any bytes that landed.
8. Purpose → allowlist/limit table as a single source in `config/constants.ts`: `PROOF_EVIDENCE` (25MB, pdf/png/jpeg/webp/zip/docx/pptx/xlsx), `PROOF_COVER` (5MB, images), `AVATAR` (2MB, images), `RESUME` (10MB, pdf/doc/docx), `COMPANY_LOGO` (2MB, images), `VERIFICATION_DOC` (10MB, pdf/png/jpeg).

## Database tasks

Migration `03_storage_objects` per [`../database/migrations.md`](../database/migrations.md) §2 — the `storage_objects` table, `StoragePurpose`/`StorageStatus` enums, plus the partial index `storage_objects_pending_idx` (§4.2) for the sweep job's query.

## API tasks

`GET /files/:objectId/url`, `DELETE /files/:objectId` — full contract in [`../api/files.md`](../api/files.md) §3 and its closing section.

## Validation rules

VR-21 through VR-26 from [`../validation-rules.md`](../validation-rules.md): filename length, MIME allowlist membership, declared-size bounds, magic-byte match, declared-vs-actual size match.

## Acceptance criteria

Full list in [`../architecture/file-storage.md`](../architecture/file-storage.md) §12, notably:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a presign for `PROOF_EVIDENCE` | requested with `mimeType: "application/x-msdownload"` | `422 FILE_TYPE_NOT_ALLOWED` |
| AC-2 | a `.exe` renamed to `.pdf`, presigned as `application/pdf` | uploaded and `complete()` called | `422 FILE_CONTENT_MISMATCH` — caught here, not accepted on the client's `Content-Type` |
| AC-3 | a `StorageObject` at `PENDING`, created 61 minutes ago | the sweep job runs | the row and any bytes are deleted |
| AC-4 | a private object | a non-entitled caller requests its read URL | `404`, not `403` |
| AC-5 | any response, anywhere in the system | inspected | contains no raw storage key — only signed URLs or nothing |
| AC-6 | two proofs, each uploading a file named `report.pdf` | both complete | both objects exist independently at distinct server-generated keys — no collision, unlike the old `proofs/{uid}/draft/` bug |

## Notes for the implementer

This ticket has no public-facing "feature" of its own — it's the plumbing `201`, `212`, `101`, and `105` all build on. Get the two-step presign/complete flow exactly right here; every consumer copies the client-side pattern from [`../api/files.md`](../api/files.md) §"Client integration" verbatim.
