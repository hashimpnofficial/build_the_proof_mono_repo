# Ticket 211 — Public Portfolio & Profile Strength

**Complexity:** M · **Order:** 27 · **Dependencies:** `210`, `207`

---

## Objective

The public-facing builder page, its privacy tiers, and the server-computed completeness score. Feature spec: [`../features/proof-builder/05-builder-profile-portfolio.md`](../features/proof-builder/05-builder-profile-portfolio.md) "Privacy"/"Profile strength".

Both are v2 pages (*Privacy*, *Profile Strength*) with **zero backing implementation** in the old system — `profiles` had `allow read: if true`, meaning every profile was unconditionally world-readable.

## Scope

**In:** `GET /public/builders/:username`, `GET /public/builders/:username/proofs`, `GET /builder-profile/strength`, the three-tier visibility gate.

**Out:** resume (`212`).

## Dependencies

`210` (the profile to make public), `207` (the proof public-gate predicate this ticket reuses for the portfolio's proof list).

## Backend tasks

1. `visibility: PUBLIC | COMPANY_ONLY | PRIVATE` gate on `GET /public/builders/:username`:
   - `PUBLIC`: anyone.
   - `COMPANY_ONLY`: any authenticated user with an active company membership (checked via the `Actor.memberships` array from `002`).
   - `PRIVATE`: owner and platform admin only.
   - Every non-entitled case is `404`, **never `403`** — a `403` would confirm the username exists.
2. **A verified proof stays publicly readable at its own slug regardless of the owner's profile visibility tier.** The tier governs the *portfolio page*, not the proof itself — a proof is meant to be a portable, shareable credential. Reuse `207`'s public-proof predicate unchanged; do not add a second visibility check on top of it.
3. `email`/`phone` exposed only when `showEmail`/`showPhone` are explicitly enabled — independent of `visibility`.
4. `GET /builder-profile/strength`: computed server-side, per the weighted criteria table in the feature spec (avatar 10, headline 10, bio≥120chars 15, ≥3 skills 15, ≥1 experience 10, ≥1 education 5, ≥1 social link 5, resume 10, ≥1 verified proof 20). Returns both the numeric score **and** the list of unmet criteria in one response.
5. `verifiedProofCount` per skill on the public portfolio — a live join against verified proofs referencing that skill, not a cached count. This is the platform's core premise made literal: a listed skill is backed by verified evidence, not a self-report.

## Database tasks

No new tables — uses `ProfileVisibility` from `210`'s migration and the proof tables from `203`/`207`.

## API tasks

`GET /public/builders/:username`, `GET /public/builders/:username/proofs`, `GET /builder-profile/strength` — [`../api/builder-profile.md`](../api/builder-profile.md) §1, §4.

## Validation rules

None beyond the visibility gate logic itself.

## Acceptance criteria

AC-4, AC-5, AC-6, AC-7, AC-15 from [`../features/proof-builder/05-builder-profile-portfolio.md`](../features/proof-builder/05-builder-profile-portfolio.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a `PRIVATE` profile | an anonymous visitor requests it | `404` |
| AC-2 | a `COMPANY_ONLY` profile | a company member requests it | `200`; an anonymous visitor gets `404` |
| AC-3 | a `PRIVATE` profile's verified proof | requested at its own slug | `200` — the proof is public regardless of the profile's tier |
| AC-4 | a builder with avatar, headline, 150-char bio, 3 skills, no education, no links, no resume, 1 verified proof | strength requested | `70`, with `unmet` naming `education`, `socialLink`, `resume` |
| AC-5 | a skill referenced by 2 verified proofs on a profile | the public profile is fetched | `verifiedProofCount: 2` on that skill entry |
| AC-6 | `showEmail: false` | the public profile is fetched by anyone including the owner logged out | `email: null` |

## Notes for the implementer

The `404`-not-`403` discipline here is the same pattern established in `203`/`207` — this ticket is the third and final place it needs to be applied consistently. Cross-check all three against each other once this ticket lands to confirm no drift.
