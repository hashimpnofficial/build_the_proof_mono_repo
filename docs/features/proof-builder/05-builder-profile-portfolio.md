# Feature — Builder Profile and Portfolio

**Requirements:** `PB-15`, `PB-17`, `PB-18`, `PB-19`
**Tickets:** `208`, `210`, `211`, `212`
**API:** [`../../api/builder-profile.md`](../../api/builder-profile.md), [`../../api/proofs.md`](../../api/proofs.md) §4

---

## What it does

The person behind the proofs. Covers analytics on proof performance, the profile itself (bio, skills, experience, education, links), the resume, and the public portfolio page that ties it together.

v2: *Public Profile*, *Skills*, *Experience*, *Resume*, *Privacy* under *Career > Career Profile*; *Profile Strength* on the Home page; *Proof Analytics* under *My Work > Proofs*.

---

## Profile

`username` (unique, immutable once a verified proof exists), `displayName`, `headline`, `bio`, `location`, `availability`, `pronouns`, an avatar, plus ordered lists of skills, experience, and education.

### The rule that matters most

**A builder can never write `role`, `verificationStatus`, or any derived count.** These fields do not exist as writable columns; every profile-update schema is `.strict()`, so sending one is `422`, not a silent no-op.

This is a direct descendant of the one part of the old Firestore rules that was unambiguously correct — the profile field allowlist excluded exactly these fields, which is what stopped a user self-promoting to admin. Here the guarantee is stronger: the counts (`proofCount`, `certificateCount`) don't exist as stored fields at all; they're always computed at read time, so there's nothing to desync.

### Skills are proof-backed by construction

A skill on a profile carries `verifiedProofCount` — how many of the builder's `VERIFIED`/`FEATURED` proofs reference it. This is the platform's premise made literal: "Skills — tagged skill list, **backed by verified proofs**" isn't a UI label, it's a join.

---

## Privacy

Three tiers on `visibility`: `PUBLIC`, `COMPANY_ONLY`, `PRIVATE`.

| Tier | Who reads the portfolio page |
|---|---|
| `PUBLIC` | anyone |
| `COMPANY_ONLY` | any authenticated user with an active company membership |
| `PRIVATE` | the owner and admins only |

**A verified proof stays publicly readable at its own URL regardless of the profile's tier.** A proof is a portable, shareable credential — that's the point of verification. The tier controls the *portfolio page* and whether the author card links anywhere, not the proof itself.

`showEmail` / `showPhone` are independent toggles, off by default. Turning `visibility` to `PUBLIC` does not itself expose contact details.

Anywhere a non-entitled caller would learn a private profile exists, the response is `404`, never `403` — a `403` confirms the username is taken.

---

## Profile strength

A 0–100 score, computed **server-side** so the client cannot drift from the rules:

| Criterion | Weight |
|---|---:|
| Avatar | 10 |
| Headline | 10 |
| Bio ≥ 120 chars | 15 |
| ≥ 3 skills | 15 |
| ≥ 1 experience entry | 10 |
| ≥ 1 education entry | 5 |
| ≥ 1 social link | 5 |
| Resume uploaded | 10 |
| ≥ 1 verified proof | 20 |

The endpoint returns the score **and** the list of unmet criteria in one call, so a "complete your profile" prompt UI needs no separate logic duplicating these rules.

---

## Resume

One per builder. PDF/DOC/DOCX, 10 MB max. **Private by default, and it stays that way** — never part of the public evidence trail, readable only by the owner and platform admins, via a 5-minute signed URL.

This is not a relaxation of an old rule; it is the one old rule that was right (`allow read: if isOwner(userId)` in `storage.rules`), preserved deliberately. **A company can never read an applicant's resume through this platform, even for an application they're actively reviewing.** If resume-sharing-on-apply becomes a wanted feature, it needs its own consent flow — see [`../../known-gaps.md`](../../known-gaps.md).

---

## Analytics

Per-proof: views (deduplicated per viewer per day, owner views excluded, no raw IP retained) and saves (one row per `(proofId, userId)`, idempotent, never a client-writable counter).

Aggregate, at `/proofs/analytics/summary`: counts by status, **verification rate** (verified ÷ ever-submitted, `null` — not `0` — when nothing has been submitted), total views/saves, and top proofs by views.

This replaces `views`/`likes`/`comments` as freely-writable integers, which under the old Firestore rules **any signed-in user could set to any value, unlimited times**, on any published proof.

---

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a builder | they `PATCH` their profile with `{"role":"ADMIN"}` | `422` — the field is rejected, not silently dropped, and legitimate fields in the same payload still apply |
| AC-2 | a builder with no verified proofs | they change `username` | succeeds |
| AC-3 | a builder with a verified proof | they change `username` | `409 USERNAME_IMMUTABLE` |
| AC-4 | a profile at `PRIVATE` | an anonymous visitor requests the portfolio | `404` |
| AC-5 | a profile at `COMPANY_ONLY` | a company member requests it | `200`; an anonymous visitor gets `404` |
| AC-6 | a `PRIVATE` profile's verified proof | requested at its own slug | `200` — the proof is public regardless |
| AC-7 | a builder with an avatar, headline, 150-char bio, 3 skills, no education, no links, no resume, 1 verified proof | strength is requested | score = 10+10+15+15+0+0+0+20 = 70, `unmet` names `education` and `socialLink` (and `resume`) |
| AC-8 | a builder | they request another user's resume URL | `403` |
| AC-9 | a platform admin | they request a builder's resume URL | `200`, 5-minute TTL |
| AC-10 | a company `ADMIN` who received an application | they request the applicant's resume URL | `403` — company membership grants nothing here |
| AC-11 | the same anonymous viewer | views a public proof 50 times in one day | view count increases by exactly 1 |
| AC-12 | a builder | they save their own proof | rejected — owners cannot save their own work |
| AC-13 | a builder with 0 submitted proofs | requests their analytics summary | `verificationRate: null` |
| AC-14 | `isCurrent: true` and a non-null `endDate` on an experience entry | submitted | `422` — contradiction rejected, not silently resolved |
| AC-15 | a skill referenced by 2 verified proofs on a profile | the public profile is fetched | `verifiedProofCount: 2` on that skill |

---

## Out of scope

Endorsements or peer skill vouching · profile view analytics ("who viewed your profile") · custom portfolio themes/layouts · multiple resumes per builder · CV parsing/auto-fill.
