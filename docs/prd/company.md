# PRD — Company Management Module

**Status:** implementation-ready
**Scope:** company organisation, team, verification, opportunities, applications, hiring pipeline
**Requirements covered:** `CO-01` … `CO-27`

---

## 1. Summary

Companies come to Build The Proof to hire people whose skills are backed by verified work rather than self-reported claims. This module gives a company an identity on the platform, a team of people who can act on its behalf, a verified status that earns it the right to post, a set of **opportunities**, and a **pipeline** that moves applicants from first contact to hire.

The whole module is greenfield. Nothing in the existing codebase implements a company as an organisation, an opportunity, or an application — a "company" today is a single user row with `role: "company"` whose only capability is searching public profiles.

---

## 2. Problem

- **A company is not a person.** Hiring is a team activity: a recruiter screens, a hiring manager decides, an admin manages access. One shared login is unworkable and unauditable.
- **Anyone can claim to be a company.** Without verification, candidates cannot distinguish a real employer from a scraper or a scam.
- **Applications have no state.** Without a pipeline, a candidate hears nothing after applying and a company loses track of who is where.
- **Proof is the platform's differentiator but nothing consumes it.** An application that cannot carry a verified proof wastes the entire premise.

---

## 3. Personas

| Persona | Needs |
|---|---|
| **Company owner** | Register the organisation, get verified, control who has access, transfer ownership when they leave |
| **Company admin** | Manage team, offices, branding, and the career page |
| **Recruiter** | Post and manage opportunities, work the pipeline, read attached proofs |
| **Hiring manager** | Read candidates and move them through stages for their own opportunities |
| **Builder / applicant** | Find opportunities, apply with verified proof attached, and see honest status |
| **Platform admin** | Approve, reject, and suspend companies; keep the marketplace trustworthy |

---

## 4. Goals and non-goals

**Goals**

1. A company can register, get verified, invite a team, post an opportunity, and hire — end to end.
2. Every action is attributable to a person, not to a shared company login.
3. An unverified or suspended company cannot reach candidates.
4. An application can carry verified proof, making the platform's core asset useful at the point of hiring.

**Non-goals**

- Talent search, saved candidates, candidate pools (Universal Search service).
- Interview scheduling, calendars, scorecards. The `INTERVIEW` **stage** exists; interview **entities** do not.
- Offer-letter generation, e-signature, onboarding. Same seam: the `OFFER` and `HIRED` stages exist.
- Campus hiring, company challenges, hiring analytics, billing.

---

## 5. Core concepts

| Concept | Definition |
|---|---|
| **Company** | The organisation. Owns opportunities and applications. Has a verification status. |
| **CompanyMember** | The join between a `User` and a `Company`, carrying the membership role. A user may belong to several companies. |
| **Company role** | `OWNER`, `ADMIN`, `RECRUITER`, `HIRING_MANAGER`, `VIEWER`. Determines what the member can do **within that company**. Distinct from the platform role. |
| **Opportunity** | A job, internship, or gig. One of ten role types. Has its own publish lifecycle. |
| **Application** | One builder's candidacy for one opportunity. Moves through nine pipeline stages. Carries attached proofs. |
| **Stage event** | An immutable record of one pipeline transition: from, to, actor, note, timestamp. |

---

## 6. Company organisation

### 6.1 Identity

| Field | Required | Notes |
|---|---|---|
| `legalName` | ✅ | as registered |
| `displayName` | ✅ | shown publicly |
| `slug` | system | unique; generated from `displayName`; **immutable once the company has ever published an opportunity** |
| `description` | — | ≤ 4,000 characters |
| `industry` | — | from a fixed enum |
| `sizeBand` | — | `1-10`, `11-50`, `51-200`, `201-500`, `501-1000`, `1001-5000`, `5000+` |
| `website` | — | `https` only |
| `foundedYear` | — | 1800 … current year |
| `verificationStatus` | system | see §6.4 |
| `isSuspended` | system | admin-controlled |

### 6.2 Branding and career page

Logo (`image/png`, `image/jpeg`, `image/webp`, ≤ 2 MB, ≥ 128×128), a primary brand colour as a hex triple, plus career-page settings: headline, about text, and `isCareerPageLive`.

A career page is publicly reachable at `/public/companies/:slug` **only** when the company is `VERIFIED`, not suspended, and `isCareerPageLive` is true.

### 6.3 Offices

Zero or more offices: label, address lines, city, region, postal code, country (ISO 3166-1 alpha-2), and an `isPrimary` flag. **At most one office may be primary**, enforced by a partial unique index rather than by application code.

Offices are referenced by opportunities for on-site and hybrid roles.

### 6.4 Verification

```
UNVERIFIED ──submit──▶ PENDING ──approve──▶ VERIFIED ──suspend──▶ SUSPENDED
                          │                     ▲                     │
                          └──reject──▶ REJECTED─┘                reinstate
                                          │  resubmit                 │
                                          └──────────▶ PENDING ◀──────┘
```

| Transition | Who | Guard |
|---|---|---|
| submit | company `OWNER` or `ADMIN` | ≥ 1 verification document attached; company has `legalName`, `website`, and ≥ 1 office |
| approve | platform `ADMIN` | — |
| reject | platform `ADMIN` | reason ≥ 20 characters, required |
| resubmit | company `OWNER` or `ADMIN` | from `REJECTED` only |
| suspend | platform `ADMIN` | reason required |
| reinstate | platform `ADMIN` | returns to `VERIFIED` |

**Verification gates publishing.** An `UNVERIFIED`, `PENDING`, `REJECTED` or `SUSPENDED` company can create draft opportunities but cannot publish them. Suspending a company **withdraws all its published opportunities from public listings immediately** while leaving their stored status untouched, so reinstatement restores them without a bulk rewrite.

Verification documents are private objects, readable only by company admins and platform admins.

---

## 7. Team

### 7.1 Roles and permissions

| Capability | OWNER | ADMIN | RECRUITER | HIRING_MANAGER | VIEWER |
|---|:-:|:-:|:-:|:-:|:-:|
| View company, opportunities, applications | ✅ | ✅ | ✅ | ✅ | ✅ |
| Edit company details, branding, career page | ✅ | ✅ | — | — | — |
| Manage offices | ✅ | ✅ | — | — | — |
| Invite / remove members | ✅ | ✅ | — | — | — |
| Change a member's role | ✅ | ✅ ¹ | — | — | — |
| Submit / resubmit verification | ✅ | ✅ | — | — | — |
| Create / edit opportunities | ✅ | ✅ | ✅ | — | — |
| Publish / close / archive opportunities | ✅ | ✅ | ✅ | — | — |
| Move applications through stages | ✅ | ✅ | ✅ | ✅ ² | — |
| Reject an application | ✅ | ✅ | ✅ | ✅ ² | — |
| Transfer ownership | ✅ | — | — | — | — |
| Delete the company | ✅ | — | — | — | — |

¹ An `ADMIN` cannot grant or revoke `OWNER`.
² A `HIRING_MANAGER` acts only on opportunities where they are the named hiring manager.

### 7.2 Invitations

An `OWNER` or `ADMIN` invites by email with a role. The invitation produces a single-use token, valid for **7 days**.

- If the email matches an existing user, accepting creates the membership.
- If not, the invitee registers first; the token is then redeemable.
- A pending invitation can be revoked. An expired or revoked token cannot be accepted.
- A user cannot be invited twice to the same company while an invitation is pending, nor invited if already a member.
- The token is stored **hashed**; the plaintext appears only in the invitation email.

### 7.3 Ownership

**Exactly one `OWNER` per company, always.** Enforced by a partial unique index on `(companyId)` where `role = 'OWNER'`, not by application logic.

The last owner cannot be removed or demoted. Transferring ownership is a single atomic operation that promotes the target to `OWNER` and demotes the current owner to `ADMIN`.

Removing a member does not delete their history: `ApplicationStageEvent.actorId` and `AuditLog.actorId` continue to reference the user.

---

## 8. Opportunities

### 8.1 Fields

| Field | Required at publish | Notes |
|---|---|---|
| `title` | ✅ | 5–160 characters |
| `type` | ✅ | one of ten `OpportunityType` values |
| `workMode` | ✅ | `ON_SITE`, `HYBRID`, `REMOTE` |
| `description` | ✅ | ≥ 100 characters |
| `responsibilities`, `requirements` | — | Markdown text |
| `skills` | ✅ | ≥ 1, ≤ 20 skill IDs |
| `experienceLevel` | ✅ | `INTERN`, `ENTRY`, `JUNIOR`, `MID`, `SENIOR`, `LEAD` |
| `officeId` | ✅ if `ON_SITE` or `HYBRID` | must belong to the same company |
| `locationText` | — | free text for remote roles |
| `compensationMin` / `Max` / `currency` / `period` | — | if either bound is set, both and the currency are required, and `min ≤ max` |
| `headcount` | — | ≥ 1, default 1 |
| `applicationDeadline` | — | must be in the future at publish |
| `hiringManagerId` | — | must be a member of the same company |
| `slug` | system | unique per company |

### 8.2 The ten role types

`FULL_TIME` · `PART_TIME` · `INTERNSHIP` · `APPRENTICESHIP` · `FREELANCE` · `CONTRACT` · `CAMPUS` · `GRADUATE` · `REMOTE` · `WALK_IN`

Taken verbatim from the v2 *Create Opportunity* role-type picker. `REMOTE` is retained for fidelity even though it overlaps `workMode` — see [`../assumptions-and-decisions.md`](../assumptions-and-decisions.md) `AD-07`.

**One filterable list, not ten pages.** v2 is explicit: "one filterable view across all role types, replacing nine separate type pages". There are no per-type endpoints.

### 8.3 Lifecycle

```
DRAFT ──publish──▶ PUBLISHED ──close──▶ CLOSED ──archive──▶ ARCHIVED
                       │                   │                    │
                       └───── close ───────┘                 restore
                                           ▲                    │
                                           └────────────────────┘
```

| Transition | Guard |
|---|---|
| **publish** | company is `VERIFIED` and not suspended; every publish-required field present; deadline in the future |
| **close** | from `PUBLISHED`. Stops accepting applications. The pipeline stays fully workable |
| **archive** | from `CLOSED` only. Removed from company list views by default |
| **restore** | from `ARCHIVED` → `CLOSED` |

A published opportunity's `type`, `title` and `slug` are frozen; other fields remain editable so a live posting can be corrected. Every edit to a published opportunity is written to the audit log.

Re-publishing a closed opportunity is **not** supported; the correct action is to duplicate it. Reopening would corrupt the meaning of `closedAt` and of any application's stage history.

---

## 9. Applications and the pipeline

### 9.1 Applying

A builder applies to a `PUBLISHED` opportunity whose deadline has not passed. Guards:

- one application per `(opportunityId, builderId)`, enforced by a unique constraint;
- the applicant's platform role must be `BUILDER`;
- a member of the hiring company cannot apply to their own company's opportunity;
- optional cover note, ≤ 2,000 characters;
- optional attached proofs — see §9.3.

The application enters at stage `APPLIED`.

### 9.2 The nine stages

```
APPLIED → PROOF_REVIEW → QUALIFIED → SHORTLISTED → ASSESSMENT → INTERVIEW → OFFER → HIRED
   │            │            │            │            │            │         │
   └────────────┴────────────┴────────────┴────────────┴────────────┴─────────┴──▶ REJECTED
```

- Forward movement may **skip** stages — a strong candidate can go `APPLIED → SHORTLISTED` directly. Skipping is recorded as one event with both endpoints.
- Backward movement is allowed **one stage at a time**, requires a note, and is audited. It exists because mis-clicks happen; it is not a normal workflow.
- `REJECTED` is reachable from any active stage and requires a reason.
- `HIRED` and `REJECTED` are terminal. Reopening a terminal application is not supported.
- A withdrawn application (`withdrawnAt` set by the builder) leaves the pipeline and cannot be moved.

Every transition writes an immutable `ApplicationStageEvent`. **The current stage is derivable from the event log**, and the denormalized `stage` column exists purely for query performance; a consistency check between them is part of the test suite.

Full table with guards and side effects: [`../workflows/application-pipeline.md`](../workflows/application-pipeline.md).

### 9.3 Attached proofs — the module seam

An application may carry up to **5** attached proofs. Each attachment is validated at attach time:

1. the proof exists;
2. its `ownerId` equals the applicant's user ID;
3. its status is `VERIFIED` or `FEATURED`.

The attachment stores a **snapshot** of the proof's title, summary, slug and verification date alongside the foreign key. This means the company always sees what was actually submitted, even if the builder later archives the proof or it is re-verified with different content. The live proof is linked but the record is stable.

A builder may add or remove attachments only while the application is at `APPLIED` or `PROOF_REVIEW`. After that the evidence set is frozen.

### 9.4 Company views

One list endpoint with filters, surfacing every v2 nav page:

| v2 page | Filter |
|---|---|
| All Applicants | none |
| New Applications | `stage=APPLIED&since=<7d>` |
| Proof Submitted | `hasProofs=true` |
| Applied … Rejected (9 pages) | `stage=<STAGE>` |

Plus `GET /companies/:id/applications/stage-counts`, returning a count per stage for a given opportunity — this is what the v2 *Pipeline Snapshot* renders.

### 9.5 Builder views

The mirror, scoped to the authenticated applicant, covering the v2 *Career > Applications* pages: All, Submitted, Proof Review, Qualified, Shortlisted, Assessment, Interview, and Outcome (`HIRED` or `REJECTED`).

**A builder never sees another applicant, never sees a stage note, and never sees the internal rejection reason.** They see their own stage, the date it changed, and — if the company chose to share it — a candidate-facing message. This distinction between an internal note and a shared message is enforced by two separate fields, not by a flag on one field.

---

## 10. Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| **AC-1** | a registered user with no company | they create a company | the company exists and they are its sole `OWNER` |
| **AC-2** | an `UNVERIFIED` company | it attempts to publish an opportunity | rejected with `409` naming verification as the blocker |
| **AC-3** | a company with no offices | it submits for verification | rejected with `422` listing every unmet prerequisite |
| **AC-4** | a `PENDING` company | an admin rejects it with no reason | rejected with `422`; with a reason ≥ 20 chars it becomes `REJECTED` |
| **AC-5** | a `VERIFIED` company with 3 published opportunities | an admin suspends it | all 3 disappear from public listings immediately, and their stored status is unchanged |
| **AC-6** | a suspended company | it is reinstated | the same 3 opportunities are publicly visible again with no per-record write |
| **AC-7** | a company with one `OWNER` | that owner is removed or demoted | rejected with `409` |
| **AC-8** | an `OWNER` | they transfer ownership to an `ADMIN` | in one transaction the target becomes `OWNER` and the source becomes `ADMIN`; the single-owner index never sees two |
| **AC-9** | an `ADMIN` | they attempt to grant `OWNER` | rejected with `403` |
| **AC-10** | a pending invitation older than 7 days | the invitee accepts it | rejected with `410 Gone` |
| **AC-11** | an existing member | they are invited again | rejected with `409` |
| **AC-12** | an opportunity with `workMode=ON_SITE` and no `officeId` | it is published | rejected with `422` |
| **AC-13** | an opportunity with `compensationMin` > `compensationMax` | it is saved | rejected with `422` |
| **AC-14** | a `PUBLISHED` opportunity | its `type` is changed | rejected with `409`; changing `description` succeeds and is audited |
| **AC-15** | a builder | they apply twice to the same opportunity | the second returns `409` |
| **AC-16** | a member of company X | they apply to company X's opportunity | rejected with `403` |
| **AC-17** | a `CLOSED` opportunity | a builder applies | rejected with `409` |
| **AC-18** | an application at `APPLIED` | a recruiter moves it to `SHORTLISTED` | it succeeds, and one stage event records `APPLIED → SHORTLISTED` |
| **AC-19** | an application at `INTERVIEW` | a recruiter moves it back to `APPLIED` | rejected — backward movement is one stage at a time |
| **AC-20** | an application at `HIRED` | any stage change is attempted | rejected with `409` |
| **AC-21** | a builder | they attach a proof owned by someone else | rejected with `403` |
| **AC-22** | a builder | they attach a `DRAFT` proof | rejected with `422` naming the required statuses |
| **AC-23** | an application with an attached proof | the builder archives that proof | the company still sees the snapshotted title, summary and verification date |
| **AC-24** | an application at `SHORTLISTED` | the builder tries to detach a proof | rejected — attachments are frozen after `PROOF_REVIEW` |
| **AC-25** | a `HIRING_MANAGER` | they act on an opportunity they do not manage | rejected with `403` |
| **AC-26** | a `VIEWER` | they attempt any stage change | rejected with `403` |
| **AC-27** | a builder viewing their own application | the response is inspected | it contains no internal stage note, no rejection reason, and no other applicant |
| **AC-28** | an opportunity with 5,000 applications | stage counts are requested | one query returns all nine counts in < 200 ms p95 |

---

## 11. Out of scope — and why

| Excluded | Reason |
|---|---|
| Talent Search, Smart Filters, Saved Searches, Saved Candidates | Universal Search service — a separate shared platform service in v2 |
| Interview scheduling, calendars, scorecards, templates | Scheduling module. The `INTERVIEW` stage is in scope; the entity is not |
| Offer letters, e-signature, joining, employees | Offer module. The `OFFER` and `HIRED` stages are in scope |
| Campus hiring, drives, colleges | Depends on the Partner module |
| Company challenges | Challenges module |
| Hiring analytics, funnels, ROI, source performance | Analytics Platform. Per-stage counts are in scope; trends are not |
| Billing & subscription | Billing module |
| Company dashboard widgets | Composed entirely of reads already provided by the opportunity and application list endpoints |
