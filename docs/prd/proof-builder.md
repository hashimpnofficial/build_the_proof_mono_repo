# PRD — Proof Builder Module

**Status:** implementation-ready
**Scope:** proof entity, evidence, lifecycle, templates, analytics, builder profile, public portfolio
**Requirements covered:** `PB-01` … `PB-19`

---

## 1. Summary

Build The Proof replaces resumes and certificates with **verified, evaluated, real work**. A *proof* is a single piece of work a person has done, described in a structured way, backed by evidence, and signed off by a reviewer. A person with at least one verified proof is a **Proof Builder**.

This module owns the proof: how it is created, what evidence it carries, how it moves from a private draft to a publicly verifiable credential, and how it is presented on the builder's portfolio.

It does **not** own the reviewer's experience (queue, workload, earnings), programs, challenges, or certificates. It exposes the transitions a reviewer needs; a future Mentor module builds its workflow on top of them.

---

## 2. Problem

- **Portfolios prove activity, not competence.** They are unstructured, inconsistent, and evaluated against no standard.
- **Certificates measure attendance, not skill.** There is no evaluation layer between "did the course" and "can do the job".
- **Self-reported skills are unverifiable.** A hiring company cannot trust a claimed skill without third-party corroboration.

A proof solves this by pairing a *structured description of work* with *inspectable evidence* and a *recorded human decision*.

---

## 3. Personas

| Persona | Needs from this module |
|---|---|
| **Builder** (student, graduate, career switcher, professional) | A low-friction way to turn real work into a credible, shareable credential. Clear feedback when a submission falls short. A portfolio that reads as evidence, not as claims. |
| **Reviewer** (mentor or platform admin) | To claim a submission, inspect its evidence, and record a decision with a reason. |
| **Company / recruiter** | To read a verified proof and trust that a human evaluated it. |
| **Visitor** | To browse and search publicly verified work. |

---

## 4. Goals and non-goals

**Goals**

1. A builder can go from "I did this work" to a publicly verifiable proof in one sitting.
2. Every verified proof carries provenance: who verified it, when, and against what.
3. Nothing private is ever publicly readable — drafts, rejected work, and resumes stay private by construction.
4. The proof list is fast and predictable at 10,000 proofs per builder, not just at 10.

**Non-goals**

- Automated or AI evaluation of any kind (explicitly dropped — see [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-01).
- Reviewer queue management, assignment, SLA, or compensation.
- Certificates, badges, gamification, leaderboards.
- Programs, workshops, assignments, enrollments.

---

## 5. Core concepts

| Concept | Definition |
|---|---|
| **Proof** | One piece of work, described and evidenced. The atomic unit of the platform. |
| **Evidence** | A file or a link attached to a proof. Files live in object storage; links are URLs. Both are `ProofFile` rows distinguished by `kind`. |
| **Proof template** | A reusable starting format (project write-up, case study, code sample) that pre-fills a proof's structure. |
| **Builder profile** | The person behind the proofs: headline, bio, skills, experience, education, links. |
| **Portfolio** | The public view of a builder — their profile plus their verified and featured proofs. |
| **Skill** | A row in the shared taxonomy. Proofs and profiles reference skills by ID, never by free text. |

---

## 6. The proof

### 6.1 Fields

| Field | Required | Notes |
|---|---|---|
| `title` | ✅ | 5–160 characters |
| `summary` | ✅ | one-line, ≤ 280 characters — used on cards and in the directory |
| `description` | ✅ | ≥ 50 characters — what the work was |
| `roleTitle` | — | the builder's role in the work |
| `challenge` | — | the problem being solved |
| `contribution` | — | what specifically this person did |
| `outcome` | — | the measurable result |
| `timelineStart` / `timelineEnd` | — | real dates, not the free-text `"May-Jun 2026 - 6 weeks"` in use today |
| `skillCategoryId` | ✅ | **the builder chooses this** — today it is silently defaulted |
| `skills` | ✅ | ≥ 1, ≤ 12 skill IDs |
| `tools` | — | ≤ 20 free-text tool names |
| `evidence` | ✅ at submit | ≥ 1 file or link |
| `status` | system | see §7 |
| `slug` | system | globally unique, generated from title, immutable once verified |
| `visibility` | system | derived from `status` |

`description` and every long-form field are stored as plain text and rendered as Markdown. HTML is rejected at the boundary, not sanitized after storage.

### 6.2 Evidence

| Rule | Value |
|---|---|
| Allowed MIME types | `application/pdf`, `image/png`, `image/jpeg`, `image/webp`, `application/zip`, and the Office document types (`docx`, `pptx`, `xlsx`) |
| Max file size | 25 MB per file |
| Max total per proof | 100 MB |
| Max evidence items | 20 per proof (files + links combined) |
| Link schemes | `https` only. `http`, `javascript:`, `data:` and `file:` are rejected |

MIME type is validated **server-side against the file's magic bytes**, not against the client-supplied `Content-Type`. Size is stored as an integer byte count, never as a display string.

Uploads are presigned and direct-to-storage. The proof must exist before evidence can be attached, which fixes the current defect where every upload lands in a shared `proofs/{uid}/draft/` folder and same-named files silently overwrite each other.

---

## 7. Lifecycle

```
            ┌──────────────────────────────── restore ─────────────────────────┐
            │                                                                  │
            ▼                                                                  │
        ┌───────┐  submit   ┌───────────┐  claim   ┌──────────────┐        ┌────────┐
   ─────│ DRAFT │──────────▶│ SUBMITTED │─────────▶│ UNDER_REVIEW │        │ARCHIVED│
        └───────┘           └───────────┘          └──────┬───────┘        └────────┘
            ▲                     ▲                       │                     ▲
            │                     │              ┌────────┼────────┐            │
          delete                  │              ▼        ▼        ▼            │
         (draft only)             │        ┌──────────┐ ┌───┐ ┌──────────┐      │
                                  │        │ VERIFIED │ │ R │ │ REJECTED │──────┤
                                  │        └────┬─────┘ │ E │ └──────────┘  archive
                                  │             │       │ V │                   │
                                  │        feature/     │ I │                   │
                                  │        unfeature    │ S │                   │
                                  │             ▼       │ I │                   │
                                  │        ┌──────────┐ │ O │                   │
                                  │        │ FEATURED │─┴─N─┘                   │
                                  │        └──────────┘   │            archive   │
                                  │                       │                      │
                                  └───── resubmit ────────┘                      │
                                    (REVISION_REQUESTED)                         │
                                                                                 │
                          VERIFIED / FEATURED / REJECTED ──── archive ───────────┘
```

| State | Who sees it | Editable by builder | Public |
|---|---|---|---|
| `DRAFT` | owner | ✅ | ❌ |
| `SUBMITTED` | owner, reviewers, admin | ❌ | ❌ |
| `UNDER_REVIEW` | owner, claiming reviewer, admin | ❌ | ❌ |
| `REVISION_REQUESTED` | owner, admin | ✅ | ❌ |
| `VERIFIED` | everyone | ❌ | ✅ |
| `FEATURED` | everyone | ❌ | ✅ |
| `REJECTED` | owner, admin | ❌ | ❌ |
| `ARCHIVED` | owner, admin | ❌ | ❌ |

Full transition table, guards, and side effects: [`../workflows/proof-lifecycle.md`](../workflows/proof-lifecycle.md).

### 7.1 Submission gate

A proof cannot leave `DRAFT` unless it has a title, a summary, a description of at least 50 characters, a skill category, at least one skill, and at least one piece of evidence. The gate is evaluated server-side and returns **every** unmet condition at once, not the first one.

### 7.2 Review

A reviewer claims a `SUBMITTED` proof, which moves it to `UNDER_REVIEW` and locks it to that reviewer. Only the claiming reviewer or an admin may decide it. A reviewer may release a claim, returning the proof to `SUBMITTED`.

Three decisions, all recorded in a `ProofReview` row:

| Decision | Result | Reason |
|---|---|---|
| **Verify** | → `VERIFIED`, `verifiedAt` set, proof becomes public | optional |
| **Request revision** | → `REVISION_REQUESTED`, builder may edit and resubmit | **required**, ≥ 20 characters |
| **Reject** | → `REJECTED`, terminal until archived | **required**, ≥ 20 characters |

`REJECTED` is terminal. Unlike PRD v1.2, there is no cooldown-then-redraft path — a rejected proof is archived and a new one is created if the builder wants to try again. This keeps the audit trail honest: a rejected proof stays rejected.

---

## 8. Featured and archived

**Featured** — a verified proof pinned to the top of the portfolio. Reachable only from `VERIFIED`; unfeaturing returns it to `VERIFIED`. A builder may feature at most **6** proofs; attempting a seventh returns a validation error naming the limit.

**Archived** — hidden from public view but kept on record. Reachable from `VERIFIED`, `FEATURED` and `REJECTED`. Restoring returns the proof to the state it came from, which is read from the `ProofStatusEvent` history rather than stored on the proof.

Archiving a `FEATURED` proof frees a featured slot.

---

## 9. Templates

A proof template is a named, reusable structure: a title pattern, a set of prompts for the long-form fields, and a suggested evidence checklist. Three seeded templates match the Detailed PDF: **Project Write-up**, **Case Study**, **Code Sample**.

Templates are platform-owned (created by admins). A builder creates a proof *from* a template; the resulting proof is a normal proof with no ongoing link to the template beyond a `templateId` recorded for analytics.

---

## 10. Analytics

Per proof and in aggregate:

| Metric | Definition |
|---|---|
| **Views** | Distinct viewer-days on a public proof. Recorded server-side, deduplicated per viewer per day, rate-limited. Owner views are excluded. |
| **Saves** | Distinct users who bookmarked the proof. One row per `(proofId, userId)`, so the count is derived, never stored and never writable. |
| **Verification rate** | For a builder: verified proofs ÷ proofs ever submitted. |

This deliberately replaces the current `likes` field, which any signed-in user can set to any value, unlimited times.

---

## 11. Builder profile and portfolio

### 11.1 Profile

`username` (unique, immutable after first publish), `displayName`, `headline`, `bio`, `location`, `availability`, `pronouns`, `avatarKey`, plus lists of `skills`, `ExperienceEntry`, `EducationEntry`, and `SocialLink`.

**A builder may never change their own `role`, `verificationStatus`, or any derived count.** This invariant is inherited directly from the Firestore field allowlist and is the single most important authorization rule on the profile.

### 11.2 Privacy

Three visibility tiers, set per profile:

| Tier | Who can read the profile |
|---|---|
| `PUBLIC` | anyone, including anonymous visitors |
| `COMPANY_ONLY` | authenticated users with a company membership |
| `PRIVATE` | the owner and admins |

Verified proofs remain publicly readable at their own URL regardless of profile visibility — a proof is a credential and is meant to be shareable. What the profile tier controls is the *portfolio page* and whether the proof's author card links anywhere.

Contact details (`email`, `phone`) have their own boolean toggles and are never exposed at `PUBLIC` unless explicitly enabled.

### 11.3 Profile strength

A 0–100 completeness score with named unmet criteria, computed server-side so the client cannot drift:

| Criterion | Weight |
|---|---:|
| Avatar uploaded | 10 |
| Headline set | 10 |
| Bio ≥ 120 characters | 15 |
| ≥ 3 skills | 15 |
| ≥ 1 experience entry | 10 |
| ≥ 1 education entry | 5 |
| ≥ 1 social link | 5 |
| Resume uploaded | 10 |
| ≥ 1 verified proof | 20 |

The endpoint returns the score **and** the list of unmet criteria, so the UI can render prompts without duplicating the rules.

### 11.4 Resume

One resume per builder. PDF, DOC or DOCX, max 10 MB. **Private by default** — never part of the public evidence trail, and served only through an authorized, short-TTL signed URL. Uploading a new resume replaces and deletes the old object.

---

## 12. Public surface

| Surface | Contents |
|---|---|
| `GET /public/proofs` | Directory of `VERIFIED` and `FEATURED` proofs. Filterable by skill, skill category, and date range; sortable by recency or views; cursor-paginated |
| `GET /public/proofs/:slug` | One proof, projected to public fields only |
| `GET /public/builders/:username` | Portfolio — profile plus verified and featured proofs, subject to the visibility tier |

Public projections are produced by a **dedicated mapper**, not by omitting fields at the controller. Reviewer notes, rejection reasons, evidence storage keys, draft content, and internal IDs never appear in a public response. This is asserted by test, not by convention.

---

## 13. Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| **AC-1** | a builder with a draft missing evidence | they submit it | submission is rejected with a list naming **every** unmet condition |
| **AC-2** | a complete draft | the builder submits it | status becomes `SUBMITTED`, `submittedAt` is set, a `ProofStatusEvent` is written |
| **AC-3** | a `SUBMITTED` proof | reviewer A claims it | status becomes `UNDER_REVIEW`, `reviewerId` is A, and a claim by reviewer B returns `409` |
| **AC-4** | an `UNDER_REVIEW` proof | the reviewer verifies it | status becomes `VERIFIED`, `verifiedAt` is set, the proof becomes publicly readable at its slug, and a `ProofReview` row records the decision |
| **AC-5** | an `UNDER_REVIEW` proof | the reviewer requests revision with no reason | the request is rejected with `422`; with a reason ≥ 20 chars, status becomes `REVISION_REQUESTED` |
| **AC-6** | a `REVISION_REQUESTED` proof | the builder edits and resubmits | status returns to `SUBMITTED` and the claim is cleared |
| **AC-7** | a `VERIFIED` proof | the **owner** attempts to edit it | the request is rejected with `403` |
| **AC-8** | a `VERIFIED` proof | the owner attempts to delete it | the request is rejected with `409` naming archive as the alternative |
| **AC-9** | a builder with 6 featured proofs | they feature a 7th | the request is rejected with `422` naming the limit of 6 |
| **AC-10** | a `DRAFT` proof | any unauthenticated request reads its slug | `404` — never `403`, so the URL does not confirm existence |
| **AC-11** | a public proof response | it is inspected | it contains no reviewer notes, no rejection reason, no storage keys, and no owner email |
| **AC-12** | a proof with 20 evidence items | a 21st is attached | rejected with `422` |
| **AC-13** | a `.exe` renamed to `.pdf` | it is uploaded as evidence | rejected on magic-byte inspection, not accepted on the client `Content-Type` |
| **AC-14** | the same viewer | they view a public proof 50 times in one day | the view count increases by exactly 1 |
| **AC-15** | a builder | they PATCH their profile with `{"role": "ADMIN"}` | the field is stripped, the request succeeds for the legitimate fields, and the role is unchanged |
| **AC-16** | a profile at `COMPANY_ONLY` | an anonymous visitor requests the portfolio | `404`; a company member gets `200` |
| **AC-17** | a builder with 10,000 proofs | they list page 1 | the response returns in < 300 ms p95 with a cursor for page 2 |
| **AC-18** | an archived proof | it is restored | it returns to the state recorded in its most recent pre-archive `ProofStatusEvent` |

---

## 14. Out of scope — and why

| Excluded | Reason |
|---|---|
| AI evaluation, confidence scores, auto-publish | Dropped with PRD v1.2; v2 has a single human path |
| Certificates, Career Passport | Certificate Service is a separate module |
| Identity / education verification | Shared Verification Engine |
| Reviewer queue, assignment, SLA, earnings | Mentor module — this module exposes the transitions it will need |
| Programs, workshops, assignments, batches | Programs module |
| Challenges, achievements, leaderboards | Challenges and gamification modules |
| Comments, likes, following | Community module. The current `comments` and `likes` counters are dropped |
| Realtime updates | See [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-11 — a known regression |
