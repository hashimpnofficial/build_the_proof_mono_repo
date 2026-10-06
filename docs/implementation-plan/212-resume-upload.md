# Ticket 212 — Resume Upload

**Complexity:** S · **Order:** 29 · **Dependencies:** `210`, `004`

---

## Objective

One private resume per builder, readable by the owner and platform admins only — never by a company, ever, regardless of context. Feature spec: [`../features/proof-builder/05-builder-profile-portfolio.md`](../features/proof-builder/05-builder-profile-portfolio.md) "Resume".

## Scope

**In:** `POST /builder-profile/resume/upload-url`, its `complete` counterpart, `GET /builder-profile/resume`, `DELETE /builder-profile/resume`.

**Out:** any resume-sharing-with-companies flow — deliberately absent, recorded as a future gap requiring its own consent mechanism (see [`../known-gaps.md`](../known-gaps.md)).

## Dependencies

`210` (a profile to attach the resume to), `004` (upload primitives).

## Backend tasks

1. `POST /builder-profile/resume/upload-url`: purpose `RESUME` (pdf/doc/docx, 10MB max), wraps `004`'s presign flow.
2. `.../complete`: on success, **replaces and deletes the previous resume object** — order matters: new object confirmed `READY` first, then the old one deleted, never the reverse (a failure mid-sequence should leave an orphan for the sweeper, not a builder with zero resumes).
3. `GET /builder-profile/resume`: **owner and platform admin only.** 5-minute signed URL TTL. This is a direct, deliberate preservation of the one part of the old `storage.rules` that was correct (`allow read: if isOwner(userId)`) — not a relaxation.
4. **Enforce at the policy layer, explicitly, that no company-scoped endpoint anywhere (including `122`'s company application view) can reach this resume** — even for an application the resume's owner has submitted. If resume access is ever wanted from the application-review flow, it needs a new consent-based feature, not a permission grant on this endpoint.
5. `DELETE /builder-profile/resume`: removes the object and clears `resumeObjectId`.

## Database tasks

No new tables — `builder_profiles.resumeObjectId` already exists from `210`'s migration, referencing `storage_objects` from `004`.

## API tasks

`POST /builder-profile/resume/upload-url`, `POST .../resume/:objectId/complete`, `GET /builder-profile/resume`, `DELETE /builder-profile/resume` — [`../api/builder-profile.md`](../api/builder-profile.md) §3.

## Validation rules

VR from `004`'s general file rules, specialized to the `RESUME` purpose (pdf/doc/docx, 10MB).

## Acceptance criteria

AC-8, AC-9, AC-10 from [`../features/proof-builder/05-builder-profile-portfolio.md`](../features/proof-builder/05-builder-profile-portfolio.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a builder | requests another user's resume URL | `403` |
| AC-2 | a platform admin | requests a builder's resume URL | `200`, 5-minute TTL |
| AC-3 | a company `ADMIN` who received an application from this builder (once `122` exists) | requests the resume URL through any endpoint | `403` — company membership grants nothing here, by design, not by oversight |
| AC-4 | a builder | uploads a second resume | the first `StorageObject` is deleted only after the second is confirmed `READY` |
| AC-5 | a builder with no resume | requests `GET /builder-profile/resume` | `404 RESUME_NOT_FOUND` |

## Notes for the implementer

AC-3 is the ticket's most important test — write it as an integration test that actually attempts the cross-module access via `122`'s real endpoint (once available) or a direct policy-function call, not just a comment noting the intent. This is exactly the kind of boundary that erodes quietly if not actively guarded by a test.
