# Ticket 210 — Builder Profile

**Complexity:** M · **Order:** 24 · **Dependencies:** `001`, `005`

---

## Objective

The builder's identity: username, bio, skills, experience, education, social links — with the self-promotion guard inherited from the one part of the old Firestore rules that was unambiguously correct. Feature spec: [`../features/proof-builder/05-builder-profile-portfolio.md`](../features/proof-builder/05-builder-profile-portfolio.md) "Profile".

## Scope

**In:** `builder_profiles` and its four child tables (`builder_skills`, `experience_entries`, `education_entries`, `social_links`); profile create/read/update; the username immutability rule.

**Out:** privacy tiers and the public portfolio endpoint (`211`); resume (`212`); profile strength scoring (`211`).

## Dependencies

`001` (a user to attach the profile to), `005` (skill validation).

## Backend tasks

1. `modules/builder-profile/` — full seven-file structure.
2. `POST /builder-profile`: one per user (`409 PROFILE_ALREADY_EXISTS` on a second attempt). `username` unique case-insensitively, reserved-word list rejected (`admin`, `api`, `support`, `about`, `login`, `settings`, `proofs`, `companies`, `builders`, `public`, `health` — namespace collision with real routes).
3. `PATCH /builder-profile`: **`role`, `verificationStatus`, `proofCount`, `certificateCount` are never accepted** — every schema is `.strict()`, so sending one is `422` naming the field, not a silent drop. This is the direct descendant of the old Firestore profile field allowlist, the one part of the old system that correctly prevented self-promotion.
4. `username` immutability: changeable freely **until** the builder has ≥1 `VERIFIED`/`FEATURED` proof, then frozen (`409 USERNAME_IMMUTABLE` with `details.reason: "has_verified_proofs"`) — this requires a live check against the Proof module (via a query, not a cross-module service call, since this is a read-only existence check, not a business operation).
5. `PUT /builder-profile/skills`: whole-set replacement (0–30 skills), validated via `005`.
6. `POST/PATCH/DELETE .../experience` and `.../education`: `isCurrent: true` with a non-null `endDate` is `422` — a contradiction rejected outright, not silently resolved by clearing one field.
7. `PUT /builder-profile/social-links`: whole-set replacement, 0–10, unique `label` within the set.

## Database tasks

Migration `05_builder_profile` per [`../database/migrations.md`](../database/migrations.md) §2 — `builder_profiles`, `builder_skills`, `experience_entries`, `education_entries`, `social_links` tables, `ProfileVisibility` enum (used starting `211`). Raw SQL (§4.5): `builder_profiles_username_lower_idx`.

## API tasks

`POST/GET/PATCH /builder-profile`, `PUT /builder-profile/skills`, `POST/PATCH/DELETE /builder-profile/experience[/:id]`, same for `/education`, `PUT /builder-profile/social-links` — [`../api/builder-profile.md`](../api/builder-profile.md) §1–2.

## Validation rules

VR-33 through VR-54 from [`../validation-rules.md`](../validation-rules.md): username format/reservation/uniqueness/immutability, headline/bio/location bounds, phone format, skill/entry/link counts and cross-field date rules.

## Acceptance criteria

AC-1, AC-2, AC-3, AC-14 from [`../features/proof-builder/05-builder-profile-portfolio.md`](../features/proof-builder/05-builder-profile-portfolio.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a builder | `PATCH`es their profile with `{"role":"ADMIN"}` alongside legitimate fields | `422` — the whole request rejected naming the unknown field, per `.strict()` (legitimate-fields-still-apply behavior is a client-retry concern, not a partial-success one, given the strict-schema design) |
| AC-2 | a builder with no verified proofs | changes `username` | succeeds |
| AC-3 | a builder with a verified proof | changes `username` | `409 USERNAME_IMMUTABLE` |
| AC-4 | `isCurrent: true` and a non-null `endDate` | submitted on an experience entry | `422` |
| AC-5 | a reserved username (`admin`) | attempted at profile creation | `422` |

## Notes for the implementer

The username-immutability check needs to query proof status, which sits in a different module — this is a read-only existence check (`EXISTS (SELECT 1 FROM proofs WHERE owner_id=? AND status IN ('VERIFIED','FEATURED'))`), not a state-changing cross-module call, so it doesn't need to go through a formal service-boundary function the way `120`'s `getAttachableProof()` does. Keep it as a direct, documented query rather than inventing a second informal seam.
