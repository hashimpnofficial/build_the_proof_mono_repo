# Company portfolio and media contracts

All paths below are relative to `/api/v1`. Existing authentication, private storage and company membership checks apply.

## Company builder portfolio

`GET /companies/:companyId/talent/:builderId/profile` requires at least VIEWER membership. It returns an active builder whose profile is PUBLIC or COMPANY_ONLY, including name, username, avatar URL, headline, bio, location, skills, education, experience, social links, saved state and real `proofCount` / `featuredCount`. Email and phone obey the builder's visibility flags. PRIVATE profiles return 404. A visible profile with no public work remains available with zero counts.

`GET /companies/:companyId/talent/:builderId/proofs?limit=12&featured=false&cursor=<uuid>` returns only PUBLIC, published/featured, unarchived proofs. Limits are 1–50. `featured=true` filters featured work; false includes published and featured work. Responses use the existing list metadata (`nextCursor`, `hasMore`), ordered by publication date then ID. A cursor outside the eligible builder/filter returns 422.

`GET /companies/:companyId/talent/:builderId/proofs/:proofId` applies the same eligibility and ownership rules. Files include signed URLs, MIME type, original filename and size; the first image in evidence order supplies the thumbnail.

`GET /companies/:companyId/builders/:builderId/context?applicationId=<uuid>` returns only snapshots submitted to that company by that builder, using application review permissions. Challenge context uses both `challengeId` and `submissionId`, restricted to OWNER, ADMIN or RECRUITER. The response contains `kind`, `name`, `profile`, `proofs`, and `sourceHref`. Current portfolio visibility does not hide consented submitted snapshots. Snapshot stories remain unchanged by later proof edits. Media URLs and legacy MIME/name metadata are resolved at read time. Cross-company or unrelated submissions return 404.

The company page is `/company/builders/:builderId`, optionally carrying the same review context query parameters.

The company case-study page is `/company/builders/:builderId/proofs/:proofId`. Submitted cards preserve the review parameters and add `snapshot=1` to the frontend URL; the page resolves the authorized context endpoint and renders that snapshot rather than the current proof. The snapshot flag is not sent to the API. Back-to-profile navigation retains the review context. Public portfolio links are shown only for current proofs belonging to PUBLIC builder profiles.

## Proof evidence

Existing upload URL, byte upload and completion endpoints remain in use. Multiple selection does not bypass existing limits: 20 evidence items, 25MB per file and 100MB per proof. Upload retry reuses the issued object ID when the byte upload or completion response has already succeeded.

`PATCH /proofs/:id/files/:fileId` updates the existing label, description and presentation schema. Only the owner of an editable proof may change evidence metadata.

`PATCH /proofs/:id/files/order` receives `{ "fileIds": ["..."] }`. The list must contain every attached evidence ID exactly once. Foreign and duplicate IDs are rejected. Reordering serializes on the proof row; cover selection moves the chosen image first.

Owner/public file DTOs and new application/challenge snapshots include MIME type and filename; snapshots also record `sortOrder`. Older snapshots remain readable.

## Builder avatar

`POST /builder-profile/avatar/upload-url` accepts filename, MIME type and size, then uses the existing signed upload contract. `POST /builder-profile/avatar/:objectId/complete` validates purpose, uploader, scope and stored bytes before attaching the image. The existing AVATAR storage limit is 2MB and accepts supported raster images. These endpoints require BUILDER role and an existing profile. `DELETE /builder-profile/avatar` clears the profile reference without deleting files still used elsewhere.

## Challenge and company images

Migration `20261007070000_challenge_cover` adds nullable `CompanyChallenge.coverObjectId`.

Challenge list/detail DTOs add `resources` (object ID, signed URL, filename, MIME type and size), `coverObjectId`, and `coverUrl`. Existing `resourceObjectIds` are retained. `PATCH /challenges/:challengeId/media` accepts `{ "resourceObjectIds": ["..."], "coverObjectId": "..." }`; cover may be null. Only attached, READY challenge resources can be retained/reordered, and a cover must be an attached image. Changes require recruiting permissions and DRAFT status. Existing limits remain ten resources, 10MB per resource. Completion is idempotent for an already attached object, including at the limit.

Company media continues to use existing upload/completion/PATCH endpoints. The GET DTO also returns `coverObjectId`. Gallery completion and removal serialize on the company row, enforce eight images, and preserve unrelated concurrent changes. The frontend supports selecting multiple gallery images in one action.
