# Conflicts and Resolutions

Where the source documents disagree with each other or with the code. Each conflict states the positions, the resolution taken, and why.

---

## The central conflict

The repository contains **two incompatible product definitions**, written months apart, and the code implements the older one.

| | **PRD v1.2** (`build-the-proof-prd_v1_2.md`) | **v2 Flow Structure** (`.docx` + PDFs) |
|---|---|---|
| Scale | Phase 1 MVP, "first 1,000 Proof Builders", 3 categories | Enterprise platform, 5 dashboards, 8 shared services, ~370 pages |
| Verification | **Dual path.** Showcase proofs → AI-only with a confidence threshold and auto-publish. Training proofs → Mentor-verified with an AI-assisted report | **Single path.** Mentor approval is the only route to verified. AI is not mentioned anywhere |
| Proof lifecycle | `draft → ai_reviewing → verified → published`, or `draft → pending_verification → under_review → verified → published` | `draft → submitted → verified → featured/archived` |
| Company dashboard | 5 pages: dashboard, candidate search, saved candidates, saved proofs, profile | 11 nav groups / 67 pages: full ATS with jobs, pipeline, interviews, offers, campus hiring, challenges |
| Proof Builder dashboard | 13 pages | 10 nav groups / 65 pages |
| Implemented in code? | **Yes** — `ui-route-map.md` and `ui-page-tickets.md` describe exactly this, and the six apps match | **No** — nothing in the code reflects v2 |

**Resolution: the v2 Flow Structure documents are authoritative.** PRD v1.2, `ui-route-map.md`, `ui-build-plan.md`, `ui-page-tickets.md`, and `mock-data-plan.md` are marked **superseded**. They remain in `docs/` for history and are mined only for detail v2 is silent on.

This decision was confirmed explicitly before this specification was written.

---

## C-01 · Proof lifecycle — which state machine

**PRD v1.2 §20A/20B** defines two state machines:

```
20A (Showcase):  AI Reviewing → score ≥ 75 → Verified → Published (AI Verified)
                              → score < 75 → Changes Requested → (×3) → Admin Escalation
20B (Training):  Pending Verification → Under Review → Approve → Verified → Published
                                                     → Request Changes → Changes Requested
                                                     → Reject → Rejected → (cooldown) → Draft
```

**v2** describes one flow, in the Shared Platform Services section:

> Proof Platform — Single proof data model and lifecycle (**draft → submitted → verified → featured/archived**) with role-based permissions, replacing four separate proof-management implementations.

and lists these Proof Builder nav pages: *Draft Proofs · Under Review · Verified Proofs · Featured Proofs · Archived Proofs*, plus these Mentor pages: *Revision Requested · Rejected*.

**The code** declares seven statuses but writes only two (`Draft`, `Pending Verification`) from the builder app, and three more (`Published`, `Changes Requested`, `Rejected`) from the mentor app. `Under Review` and `Verified` are **dead values that nothing ever writes.**

### Resolution

Adopt the v2 lifecycle. The canonical enum, assembled from the v2 page names across both the Proof Builder and Mentor dashboards:

```
DRAFT · SUBMITTED · UNDER_REVIEW · VERIFIED · REVISION_REQUESTED · REJECTED · FEATURED · ARCHIVED
```

**Dropped entirely:** `ai_reviewing`, `source_flow`, `verification_type`, confidence scores, the auto-publish threshold, the 3-attempt escalation counter, the admin escalation queue, SLA timers, and the `AI Verified` / `Mentor Verified` badge split.

**Renamed:** `"Pending Verification"` → `SUBMITTED`; `"Changes Requested"` → `REVISION_REQUESTED`.

**Merged:** `"Verified"` and `"Published"` were two separate states in v1.2 (verify, then auto-publish). v2 treats *Verified Proofs* as the published set — "proofs a mentor has approved and certified", and the flow diagram ends at *Verified Proof appears in Career Profile & Portfolio*. They collapse into a single `VERIFIED` state that is publicly visible.

See [`workflows/proof-lifecycle.md`](../workflows/proof-lifecycle.md) for the full transition table.

---

## C-02 · Is `FEATURED` a status or a flag?

**v2** lists *Featured Proofs* as a nav page alongside *Draft*, *Under Review*, *Verified* and *Archived*, and describes it as "proofs pinned to the top of the portfolio" — which reads like an attribute of a verified proof, not a distinct lifecycle state. The same ambiguity applies to *Archived Proofs*, "hidden from public view but kept on record".

Two models are defensible:

| Model | Consequence |
|---|---|
| **Status values** | `FEATURED` and `ARCHIVED` join the enum. Simple queries (`WHERE status = 'FEATURED'`), one field to reason about. But a featured proof no longer reads as `VERIFIED`, so every "is this public?" check must test two values |
| **Boolean flags** | `isFeatured` and `isArchived` alongside `status = VERIFIED`. Orthogonal and composable, but two fields to keep consistent and a nav page that maps to a compound filter |

### Resolution

**Status values**, following the v2 page structure literally. `FEATURED` is reachable only from `VERIFIED` and reverts to it. `ARCHIVED` is reachable from `VERIFIED`, `FEATURED`, and `REJECTED`, and restores to whichever state it came from (recorded in `ProofStatusEvent`).

Public visibility is therefore `status IN ('VERIFIED', 'FEATURED')` — expressed once, as a named Prisma helper and a single SQL predicate, so the two-value test is written in exactly one place.

The trade-off and the rejected alternative are recorded in [`assumptions-and-decisions.md`](../assumptions-and-decisions.md) `AD-03`.

---

## C-03 · Company Dashboard scope

**v1.2 / the code:** 5 pages. Candidate search and bookmarks. No hiring domain at all.
**v2:** 11 nav groups, 67 pages. A complete applicant tracking system.

The gap is roughly 60 pages of functionality with zero existing implementation.

### Resolution

The Company Management module covers **organisation + hiring core**:

| In | Out |
|---|---|
| Company entity, details, branding, career page, offices | Talent Search, Smart Filters, Saved Searches, Saved Candidates |
| Team members, invitations, roles, recruiters | Interviews (scheduling), Offers & Employees (documents) |
| Verification lifecycle and admin actions | Campus Hiring, Company Challenges |
| Opportunities: CRUD, ten role types, publish/close/archive, one filterable list | Hiring analytics beyond per-stage counts |
| Applications and the nine-stage pipeline | Billing & Subscription |

The `INTERVIEW` and `OFFER` **pipeline stages** are in scope; interview scheduling and offer-letter generation are not. This is a deliberate seam: an application can sit at `INTERVIEW` without an `Interview` entity existing.

---

## C-04 · Proof Builder Dashboard scope

**v2** gives the Proof Builder 10 nav groups / 65 pages, but most belong to other domains: *My Work > Programs* (Programs module), *My Work > Challenges* (Challenges module), *Community* (Messaging), *Insights* (Analytics Platform), *Account* (Billing).

### Resolution

The Proof Builder module covers **proof core + workflow + portfolio**: everything under *My Work > Proofs* (9 pages), *Career > Career Profile* (5 of 7 pages), and *Home > Profile Strength*. Programs, Challenges, Certificates, Mentors, Messaging and Billing are separate modules and are not specified here.

Two *Career Profile* pages are excluded: **Career Passport** depends on the Certificate Service, and **Verification** (identity/education) belongs to the shared Verification Engine.

---

## C-05 · Who verifies a proof?

**v2** consistently attributes verification to a **Mentor** — "Proofs a mentor has approved and certified", "Mentor: Review Queue → Approve / Request Revision (via shared Verification Engine)". But the Mentor module is **out of scope** for this specification.

This is a genuine dependency problem: the proof lifecycle has states (`UNDER_REVIEW`, `VERIFIED`, `REVISION_REQUESTED`, `REJECTED`) that only a reviewer can reach, and there is no reviewer module.

### Resolution

The Proof Builder module owns the **transitions** and their guards; it does not own the reviewer's queue, workload, SLA, earnings, or analytics.

Concretely: ticket `203` exposes claim and decision endpoints guarded by `requireRole('MENTOR' | 'ADMIN')`, and records the decision in a minimal `ProofReview` row (reviewer, decision, reason, timestamps) so that every verified proof has provenance. A future Mentor module builds its queue, assignment and SLA logic **on top of** these endpoints rather than replacing them.

Without this, `VERIFIED` would be unreachable and the module would not function.

---

## C-06 · Proof categories — fixed three, or open taxonomy?

**PRD v1.2 and the code** hard-code three categories: `"marketing" | "programming" | "finance"`, as a TypeScript union and as three seeded `categories` documents.

**v2** never mentions these three. It places *Skill Categories* — "taxonomy of skills used across the platform" — under **Super Admin > Platform Settings**, i.e. an admin-managed, open taxonomy.

### Resolution

Follow v2. `SkillCategory` and `Skill` become database tables, not a TypeScript union. The three existing categories and their seeded skills become **seed data**, not schema.

This also fixes an existing defect: skills on proofs and profiles are currently free-text strings produced by a comma-split, so `"Next.js"`, `"NextJS"` and `"next js"` are three different skills. Proofs, builder profiles and opportunities all reference `Skill` by ID.

---

## C-07 · `admin` versus `super-admin`

The two role vocabularies diverge with no translation anywhere in the code:

```ts
// types/index.ts:2   — the data model
export type UserRole   = "user" | "mentor" | "partner" | "company" | "admin";

// lib/role-apps.ts:1 — the routing model
export type PortalRole = "user" | "mentor" | "partner" | "company" | "super-admin";
```

### Resolution

One enum, uppercase, in the database:

```
BUILDER · MENTOR · PARTNER · COMPANY_USER · ADMIN
```

`"user"` becomes `BUILDER` — v2 calls this persona a *Proof Builder* throughout, and `user` is a meaningless name for a role in a system where everything is a user. `"company"` becomes `COMPANY_USER` because the platform role (this person may access company dashboards) is distinct from their **company membership role** (`OWNER`, `ADMIN`, `RECRUITER`, …), which lives on `CompanyMember`.

The frontend's `super-admin` URL segment is a routing concern and stays as-is; it is mapped at the edge, not in the domain.

---

## C-08 · Is a company a user or an organisation?

**The code:** a company is a `profiles` document with `role: "company"`. `profileId === authUid === companyId`. One row, one login, no team.

**v2:** *Team Members* — "staff accounts with dashboard access" — and *Recruiters* — "recruiter-specific accounts and permissions". Multiple humans, distinct permissions, one organisation.

### Resolution

Split them. `User` (a person, with credentials) and `Company` (an organisation) become separate tables joined by `CompanyMember`, which carries the membership role.

This is the single largest structural change in the Company module, and it means the existing company profile data does not migrate cleanly: one `profiles` row must become one `User` + one `Company` + one `CompanyMember` with role `OWNER`. Ticket `303` handles this.

---

## C-09 · Opportunity types — nine pages or one filter?

The **Detailed PDF** gives the Company Dashboard an *Opportunity Types* nav group with **ten separate pages**: Full Time Jobs, Part Time Jobs, Internships, Apprenticeships, Freelance Projects, Contract Jobs, Campus Hiring, Graduate Hiring, Remote Jobs, Walk-in Hiring.

**v2** explicitly collapses them:

> Opportunity Types — One filterable view across all role types, replacing nine separate type pages.

### Resolution

Follow v2. One `Opportunity` table with an `OpportunityType` enum of ten values, one list endpoint with a `type` filter. No per-type resources, no per-type endpoints.

Note that `REMOTE` is a *work mode* masquerading as a role type in the source list — an internship can also be remote. The schema therefore carries **both** `type: OpportunityType` (which retains `REMOTE` for fidelity to v2's picker) and a separate `workMode: ON_SITE | HYBRID | REMOTE`. See `AD-07`.

---

## C-10 · Verification badges

**PRD v1.2** defines two badges — "AI Verified" and "Mentor Verified" — driven by `verification_type`.
**The code** stores `badge` as an untyped `string` with observed values `"Verified"`, `"Mentor Verified"`, `"Pending Verification"` — a second status field, parallel to and uncoordinated with `status`.
**v2** never mentions badges.

### Resolution

**`badge` is deleted.** With a single verification path there is nothing for it to distinguish. Anything the UI needs is derivable from `status` plus the `ProofReview` record (which reviewer, when).

This removes a real class of bug: today `status` and `badge` are written in separate places and can disagree.

---

## C-11 · Realtime versus request/response

**The code** subscribes to every list with Firestore `onSnapshot`. There is zero request/response fetching and zero client cache in any of the six apps. Lists update live and implicitly.

**A REST backend cannot do this.** Replacing Firestore removes the live-update behaviour that every screen currently assumes.

### Resolution

Phase 1 is **request/response with refetch-on-navigate**. The API is designed so that adding realtime later does not require re-modelling:

- every list endpoint supports cursor pagination and a stable sort, so a future SSE stream can deliver deltas against a known position;
- every mutation returns the full updated resource, so an optimistic client does not need to refetch;
- `updatedAt` is on every table.

Server-sent events for the pipeline and the review queue are recorded in [`known-gaps.md`](../known-gaps.md) as deferred, not forgotten. This is a **real regression in user-visible behaviour** and is called out as such.

---

## C-12 · Firestore rules that should not be ported

Three rules in `firestore.rules` are security holes rather than business rules. They exist only because Firestore cannot run server-side logic, and a naive port would carry the vulnerabilities forward.

| Rule | Hole |
|---|---|
| `programs`: any signed-in user may update `['enrollments','updatedAt']` | Anyone can inflate any program's enrollment count |
| `batches`: any signed-in user may update `['enrolledCount','status']` | Anyone can fill or close any batch |
| `proofs`: any signed-in user may update `['likes']` on a published proof | Anyone can set any proof's like count to any value, unlimited times |
| `notifications`: `allow create: if isSignedIn()` | Anyone can send a notification to anyone |
| `proofs` read: includes bare `isMentor()` | **Every mentor can read every proof**, including other builders' drafts |

### Resolution

None of these becomes a field allowlist. Each becomes a **purpose-built, authorized endpoint** with server-computed effects:

- like/save becomes `POST /proofs/:id/save` with a unique constraint on `(proofId, userId)` — idempotent, one per user, count derived not stored;
- view recording is server-side and rate-limited per viewer;
- proof read access for reviewers is scoped to proofs the reviewer has claimed, or to `ADMIN`.

The two rules that *are* correct business rules — owner may never write a verified state, owner may delete only a draft — **are** ported, and are stated as `BR-04` and `BR-05` in [`business-rules.md`](../business-rules.md).

---

## C-13 · The root README describes infrastructure that does not exist

`README.md` presents the folder as a Playwright + Firestore-rules test suite with a root `package.json`, shared Firebase config, and a seed script. **None of it exists.** There is no `tests/`, no `playwright.config`, no root `package.json`, and no root-level config — only six per-app copies.

### Resolution

Not a product conflict, but it means **there is no existing test suite to validate a port against**. The authorization behaviour recorded in [`01-current-state.md`](01-current-state.md) §5 is the only written record of the rules, and every ticket therefore carries its own acceptance criteria rather than referring to existing tests.

Ticket `000` establishes the test harness that should have existed.

---

## Conflict summary

| ID | Conflict | Resolution |
|---|---|---|
| C-01 | Two proof state machines | v2 single path; AI machinery dropped |
| C-02 | `FEATURED`/`ARCHIVED` — status or flag | Status values, per v2's page structure |
| C-03 | Company dashboard: 5 pages vs 67 | Organisation + hiring core |
| C-04 | Proof Builder: 13 pages vs 65 | Proof core + workflow + portfolio |
| C-05 | Verification needs a Mentor module that is out of scope | Proof module owns transitions; Mentor module builds on them |
| C-06 | Three hard-coded categories vs an admin taxonomy | Database tables; the three become seed data |
| C-07 | `admin` vs `super-admin` | One uppercase enum; `user` → `BUILDER` |
| C-08 | Company as a user row vs an organisation | Split `User` / `Company` / `CompanyMember` |
| C-09 | Ten type pages vs one filter | One table, one enum, one filtered endpoint |
| C-10 | `badge` parallel to `status` | `badge` deleted |
| C-11 | Realtime `onSnapshot` vs REST | Request/response now, designed for SSE later; regression acknowledged |
| C-12 | Firestore rules that are security holes | Replaced by purpose-built endpoints, not ported |
| C-13 | README describes a test suite that does not exist | No baseline to port against; per-ticket acceptance criteria instead |
