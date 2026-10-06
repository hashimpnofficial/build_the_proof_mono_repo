# Ticket 101 — Company Profile & Branding

**Complexity:** S · **Order:** 10 · **Dependencies:** `100`, `004`

---

## Objective

Logo, brand colour, and the public career page settings. Feature spec: [`../features/company/01-company-organisation.md`](../features/company/01-company-organisation.md) "Branding and career page".

## Scope

**In:** logo upload (wrapping `004`'s primitives), `brandColor`, `careerHeadline`, `careerAbout`, `isCareerPageLive` toggle and its eligibility gate.

**Out:** the public career page *read* endpoint itself — that's `112`'s `GET /public/companies/:slug`, though the eligibility rule (verified + not suspended + `isCareerPageLive`) is defined here since it governs these fields.

## Dependencies

`100` (company must exist), `004` (file storage primitives for the logo).

## Backend tasks

1. `POST /companies/:id/logo/upload-url` and its `complete` counterpart — thin wrappers over `004`'s generic upload flow, purpose `COMPANY_LOGO` (2MB max, min 128×128, png/jpeg/webp). Completing **replaces and deletes** the previous logo object.
2. `PATCH /companies/:id/career-page` — accepts `careerHeadline`, `careerAbout`, `isCareerPageLive` at **any** verification status. Storing intent separately from eligibility is deliberate: setting `isCareerPageLive: true` on an unverified company has no public effect until verification approval — no second write needed at that point.
3. The eligibility predicate — `verificationStatus = VERIFIED AND isSuspended = false AND isCareerPageLive = true` — implemented once as a named function/query fragment, reused by `112`'s public endpoint and by `105`'s verification-approval side effect (which should make the page reachable immediately upon approval with zero extra writes).

## Database tasks

Extend the `companies` table (already created in `100`) with `logoObjectId`, `brandColor`, `careerHeadline`, `careerAbout`, `isCareerPageLive` if not already present in `100`'s migration — coordinate to avoid a second migration touching the same table if `100` already included these columns per the full schema.

## API tasks

`POST /companies/:id/logo/upload-url`, `POST /companies/:id/logo/:objectId/complete`, `PATCH /companies/:id/career-page` — contracts in [`../api/company.md`](../api/company.md) §2.

## Validation rules

VR-62 (brandColor hex), VR-63 (careerHeadline ≤160), VR-64 (careerAbout ≤4000).

## Acceptance criteria

AC-4, AC-5, AC-9 from [`../features/company/01-company-organisation.md`](../features/company/01-company-organisation.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a company with `isCareerPageLive: true` but `UNVERIFIED` | its public career page is requested (once `112` exists) | `404` |
| AC-2 | that same company | verification is approved | the career page becomes reachable with **no further write** to the career-page fields |
| AC-3 | a company logo | replaced | the old `StorageObject` is deleted only **after** the new one is confirmed `READY` |
| AC-4 | a 3MB PNG logo | uploaded | `413 FILE_TOO_LARGE` |
| AC-5 | `brandColor: "blue"` (not hex) | submitted | `422` |

## Notes for the implementer

This ticket cannot be fully end-to-end tested until `112` exists (nothing reads the career page yet), so its acceptance tests should verify the *fields and eligibility predicate* directly rather than through the public endpoint. Cross-reference with `112` and `105` when they land to confirm the predicate is actually reused, not reimplemented.
