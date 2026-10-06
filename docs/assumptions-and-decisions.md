# Assumptions & Decisions

Every judgement call made where the source documents were silent, ambiguous, or contradictory. Each entry states the question, the options considered, the decision, and why. Cross-referenced from wherever the decision surfaces.

Decisions confirmed directly with the requester during scoping are marked **(confirmed)**; everything else is this analysis's best reading of the source documents, offered for review.

---

## AD-01 — v2 flow structure is authoritative over PRD v1.2 **(confirmed)**

**Question:** the repo contains two incompatible product definitions — PRD v1.2 (implemented in code) and the v2 Flow Structure documents (not implemented anywhere). Which governs?

**Decision:** v2 is authoritative. PRD v1.2 and its dependent planning docs (`ui-route-map.md`, `ui-build-plan.md`, `ui-page-tickets.md`, `mock-data-plan.md`) are superseded.

**Why:** confirmed explicitly. v2 is the newer, more detailed, more structurally complete document, and the request was scoped against its module boundaries throughout.

**See:** [`analysis/04-conflicts.md`](analysis/04-conflicts.md) — the central conflict.

---

## AD-02 — Proof lifecycle: v2's simple state machine, AI machinery dropped **(confirmed)**

**Question:** PRD v1.2 has a dual AI/Mentor verification model with confidence thresholds and auto-publish; v2 describes a single `draft → submitted → verified → featured/archived` flow with no AI mentioned.

**Decision:** v2's lifecycle only. `ai_reviewing`, `source_flow`, `verification_type`, confidence scores, the auto-publish threshold, and the 3-attempt escalation counter are all dropped.

**Why:** confirmed. This was chosen over "v2 wins but keep v1.2's dual-path detail" specifically to avoid carrying forward machinery with no product owner backing it in the newer document.

**Consequence:** the `AI Verified` / `Mentor Verified` badge distinction disappears; `status` alone carries meaning. See `AD-04`.

**See:** [`analysis/04-conflicts.md`](analysis/04-conflicts.md) C-01, [`workflows/proof-lifecycle.md`](workflows/proof-lifecycle.md).

---

## AD-03 — `FEATURED`/`ARCHIVED` are status values, not boolean flags

**Question:** v2 lists *Featured Proofs* and *Archived Proofs* as nav pages parallel to *Draft*/*Under Review*/*Verified* — which reads like status values — but "pinned to the top of the portfolio" and "hidden but kept on record" also read like attributes layered on top of `VERIFIED`.

**Options considered:**
1. **Status values** — `FEATURED`/`ARCHIVED` join the `ProofStatus` enum.
2. **Boolean flags** — `isFeatured`/`isArchived` alongside `status = VERIFIED`.

**Decision:** status values (option 1).

**Why:** follows v2's literal page structure — five parallel nav pages read most naturally as five parallel states, and it keeps "what is this proof's status" a single-field question everywhere in the codebase, at the cost of "is this proof publicly visible" needing a two-value `IN` check instead of one equality. That trade-off is made once, as a named predicate (`status IN ('VERIFIED','FEATURED')`), and used everywhere — see [`architecture/technical-design.md`](architecture/technical-design.md) §4.

**Trade-off acknowledged:** a featured proof no longer reads as `VERIFIED` at a glance; anywhere code checks "is this proof verified" now needs to remember `FEATURED` also counts. This is the cost paid for a cleaner nav-to-state mapping.

**See:** [`analysis/04-conflicts.md`](analysis/04-conflicts.md) C-02, [`database/enums.md`](database/enums.md) `ProofStatus`.

---

## AD-04 — `badge` (`VerificationBadge`) is deleted entirely

**Question:** the old model had `Proof.status` and `Proof.badge` as two parallel fields, written in different places, able to disagree.

**Decision:** `badge` is removed. Nothing replaces it.

**Why:** with a single verification path (AD-02), there's nothing left for a badge to *distinguish* — the old badge existed specifically to signal `AI Verified` vs `Mentor Verified`. Anything the UI needs (who verified this, when) is derivable from `status` plus the `ProofReview` record.

**See:** [`analysis/04-conflicts.md`](analysis/04-conflicts.md) C-10, [`database/data-model.md`](database/data-model.md) "Fields deliberately absent".

---

## AD-05 — Proof `tools` field stays free text, not taxonomy-controlled

**Question:** `skills` moved from free-text comma-split to taxonomy-referenced IDs (fixing the `Next.js`/`NextJS`/`next js` fragmentation problem). Should `tools` (e.g. "Meta Ads", "GA4", "Looker Studio") get the same treatment?

**Decision:** `tools` stays `String[]`, free text, capped at 20 items / 60 chars each.

**Why:** tools are an open-ended, fast-moving universe of software products, unlike skills, which are a bounded, curated taxonomy the platform actively maintains for search/matching/verification-rate purposes. Building and maintaining a "tools taxonomy" is a meaningfully different, larger undertaking with no clear requirement driving it — v2 never asks for tool-based filtering or search. If tool-based discovery becomes a real need later, it graduates to a taxonomy then.

**See:** [`database/schema.prisma`](database/schema.prisma) `Proof.tools`.

---

## AD-06 — Company Management scope: org + hiring core, not the full 11-group v2 dashboard **(confirmed)**

**Question:** v2's Company Dashboard spans 11 nav groups / ~67 pages. "Company Management" as a module name doesn't obviously bound that.

**Options considered:**
1. Company org & account only (profile, team, verification — no hiring).
2. **Company org + hiring core** (org, team, verification + Opportunities + Applications + pipeline).
3. Full v2 dashboard (adds Talent Search, Interviews, Offers, Campus Hiring, Challenges, Analytics).
4. Admin-side company management only (Super Admin > Companies).

**Decision:** option 2.

**Why:** confirmed. This is the smallest scope that makes the module end-to-end useful (a company can actually hire someone) without pulling in three largely-independent future modules (Search, Scheduling, Offers/Documents) that have no dependency relationship on "company management" as a concept.

**See:** [`analysis/04-conflicts.md`](analysis/04-conflicts.md) C-03, [`prd/company.md`](prd/company.md) §"Out of scope".

---

## AD-07 — `OpportunityType.REMOTE` retained alongside `WorkMode`, despite the overlap

**Question:** v2's *Create Opportunity* role-type picker lists `REMOTE` as one of ten types, but "remote" is really a description of *where the work happens*, orthogonal to *what kind of role it is* (an internship can also be remote).

**Options considered:**
1. Drop `REMOTE` from the type enum, rely on `workMode` alone — breaks fidelity with v2's literal picker.
2. Conflate them — lose the distinct semantics workMode needs to carry (ON_SITE/HYBRID/REMOTE independent of employment type).
3. **Keep both, independently** — `type` retains all ten values verbatim (fidelity to the source), `workMode` carries the real semantics.

**Decision:** option 3.

**Why:** v2 enumerates the ten types explicitly and verbatim; silently dropping one would be an undocumented deviation from the source. Keeping both costs one redundant enum value and is documented clearly (here, and in the API/schema docs) rather than hidden.

**Consequence for clients:** filtering "all remote work regardless of employment type" uses `workMode=REMOTE`; matching v2's own picker category uses `type=REMOTE`. Both are valid, answering different questions.

**See:** [`analysis/04-conflicts.md`](analysis/04-conflicts.md) C-09, [`api/opportunities.md`](api/opportunities.md) §4.

---

## AD-08 — Proof Builder scope: core + workflow + portfolio, not the full 10-group v2 dashboard **(confirmed)**

**Question:** v2's Proof Builder Dashboard spans 10 nav groups / 65 pages, most belonging to Programs, Challenges, and Mentor-adjacent concerns.

**Decision:** proof core + workflow + portfolio (*My Work > Proofs*, most of *Career > Career Profile*, home-page *Profile Strength*). Excludes Programs, Challenges, Community, Insights beyond proof analytics, Account/Billing.

**Why:** confirmed. Mirrors the same "smallest end-to-end-useful slice" logic as AD-06 — a builder can fully create, submit, get verified, and showcase a proof without any of the excluded modules existing.

Two *Career Profile* sub-pages are excluded even within the kept group: **Career Passport** (depends on the not-yet-built Certificate Service) and **Verification** (identity/education — belongs to the shared Verification Engine, a distinct concept from proof verification).

**See:** [`analysis/04-conflicts.md`](analysis/04-conflicts.md) C-04, [`prd/proof-builder.md`](prd/proof-builder.md) §14.

---

## AD-09 — The module seam: `Application` owns the proof reference, via one function **(confirmed)**

**Question:** how should the Company module (Applications) and Proof Builder module (Proofs) connect, given both are meant to be independently implementable?

**Options considered:**
1. **`Application` holds `builderId`/`proofId` FKs; the seam is one exported function** (`getAttachableProof`), builder-side "my applications" views ship from the Company module.
2. Defer the seam entirely — build both modules with zero cross-references in phase 1, add attachment as a phase-2 integration ticket.

**Decision:** option 1.

**Why:** confirmed. Deferring the seam would mean applications can't carry the platform's core differentiator (verified proof) at all in phase 1, which undercuts the entire premise of "hire on evidence, not resumes." Making it one narrow function (rather than the Application module querying `Proof` directly) keeps the modules genuinely independent in every other respect — see [`architecture/backend-overview.md`](architecture/backend-overview.md) §5.

**See:** ticket `120`, [`features/company/05-application-pipeline-management.md`](features/company/05-application-pipeline-management.md) §"The module seam".

---

## AD-10 — Backend location and structure: `backend/` folder, modular monolith **(confirmed)**

**Question:** where does the new Express+Prisma service live relative to the six existing frontend repos, and how is it internally organized?

**Options considered:**
1. **New `backend/` folder in this repo**, modular monolith with strict module-per-folder boundaries.
2. Same, but with an explicit note emphasizing module independence for future service extraction.
3. A fully separate repository.

**Decision:** option 1, with the module-independence discipline of option 2 folded in as a first-class architectural rule (see [`architecture/backend-overview.md`](architecture/backend-overview.md) §1) rather than a separate choice — the two aren't actually in tension.

**Why:** confirmed. Co-locating keeps the six frontend repos and the new backend in one place for now, while the strict module boundaries (no cross-module Prisma access, `no-restricted-imports` lint rule) preserve the option to extract a module into its own service later without a rewrite.

**See:** [`architecture/backend-overview.md`](architecture/backend-overview.md) §1–2.

---

## AD-11 — Auth and storage are in scope, built from scratch **(confirmed)**

**Question:** removing Firebase removes Auth and Storage. Are these in scope for this plan, or assumed to exist externally?

**Decision:** both in scope. JWT + RBAC foundation (tickets `001`/`002`), S3-compatible storage with a swappable driver interface (ticket `004`).

**Why:** confirmed — without them, neither module's authorization rules (the majority of the business-rules document) or evidence-file handling (a core Proof Builder requirement) could be implemented at all. "Assume auth already exists" was considered and rejected specifically because it would leave the plan unable to specify the authorization matrices that are most of its value.

**See:** tickets `001`, `002`, `004`; [`architecture/authorization.md`](architecture/authorization.md); [`architecture/file-storage.md`](architecture/file-storage.md).

---

## AD-12 — Three launch skill categories become seed data, not schema

**Question:** PRD v1.2 and the existing code hard-code `CategorySlug = "marketing" | "programming" | "finance"` as a TypeScript union. v2 places *Skill Categories* under Super Admin > Platform Settings as admin-managed taxonomy.

**Decision:** `SkillCategory`/`Skill` are database tables. The three existing categories become seed rows, not enum values.

**Why:** follows v2's model directly — an admin-editable taxonomy cannot be a compile-time enum. This also happens to fix the free-text skill fragmentation problem as a side effect, since skills become taxonomy-referenced by ID rather than comma-split strings.

**See:** [`analysis/04-conflicts.md`](analysis/04-conflicts.md) C-06, ticket `005`.

---

## AD-13 — Role vocabulary: `user`/`admin` and `super-admin` collapse into one enum

**Question:** the old codebase had two divergent role vocabularies with no translation — `UserRole` (data layer) used `"admin"`, `PortalRole` (routing layer) used `"super-admin"` for the same person.

**Decision:** one uppercase `PlatformRole` enum: `BUILDER, MENTOR, PARTNER, COMPANY_USER, ADMIN`. `"user"` becomes `BUILDER` (v2 calls this persona "Proof Builder" throughout); `"company"` becomes `COMPANY_USER` (distinguishing the *platform* role from the *company membership* role on `CompanyMember`, which is a genuinely separate dimension — see `architecture/authorization.md` §1).

**Why:** a defect fix as much as a naming choice — two vocabularies for one concept was already a bug waiting to surface as a routing/permission mismatch.

**See:** [`analysis/04-conflicts.md`](analysis/04-conflicts.md) C-07, [`database/enums.md`](database/enums.md) `PlatformRole`.

---

## AD-14 — Realtime updates are not carried forward in phase 1

**Question:** every list in the old six apps was a live Firestore `onSnapshot` subscription. A REST backend cannot replicate this without SSE/websockets.

**Decision:** phase 1 is request/response with refetch-on-navigate. The API is deliberately shaped (cursor pagination with stable sort, mutations returning the full updated resource) so SSE can be layered on later without a re-model.

**Why:** building realtime infrastructure for two modules with no stated requirement for it would be scope creep beyond what was asked. The shape decisions that keep the door open cost nothing now.

**Consequence — a real, acknowledged regression:** a mentor's review decision, a stage change on an application, etc. will no longer appear live in another open tab without a manual refresh. This is called out explicitly, not glossed over — see [`known-gaps.md`](known-gaps.md).

**See:** [`analysis/04-conflicts.md`](analysis/04-conflicts.md) C-11, ticket `302`.

---

## AD-15 — Resumes are never readable by a company, even one actively reviewing an application

**Question:** the old `storage.rules` correctly restricted resume reads to the owner only. Should a company reviewing an application gain read access, given they're now in a legitimate hiring relationship with the applicant?

**Decision:** no. Resume access remains owner + platform admin only, with no exception carved out for the application-review context.

**Why:** this wasn't explicitly asked for by v2 (which doesn't mention resume-sharing-on-apply as a feature), and granting it would be inventing a new consent/disclosure mechanism without a specified requirement to build it against — resume sharing has real privacy implications (an applicant may not want their current employer, reachable via the same platform, to see they're job-hunting) that deserve a deliberate, consent-based design, not an incidental permission grant.

**See:** [`business-rules.md`](business-rules.md) BR-39, ticket `212`, [`known-gaps.md`](known-gaps.md).

---

## Decisions confirmed vs. inferred — summary

| ID | Decision | Status |
|---|---|:-:|
| AD-01 | v2 authoritative over PRD v1.2 | confirmed |
| AD-02 | Simple lifecycle, AI machinery dropped | confirmed |
| AD-03 | Featured/Archived as status values | inferred |
| AD-04 | `badge` deleted | inferred (follows AD-02) |
| AD-05 | `tools` stays free text | inferred |
| AD-06 | Company scope = org + hiring core | confirmed |
| AD-07 | `OpportunityType.REMOTE` retained alongside `WorkMode` | inferred |
| AD-08 | Proof Builder scope = core + workflow + portfolio | confirmed |
| AD-09 | Application owns the proof-attachment seam | confirmed |
| AD-10 | `backend/` folder, modular monolith | confirmed |
| AD-11 | Auth + storage in scope, built from scratch | confirmed |
| AD-12 | Skill categories become seed data | inferred (follows v2's Platform Settings placement) |
| AD-13 | One role enum, `BUILDER`/`COMPANY_USER` naming | inferred (defect fix) |
| AD-14 | No realtime in phase 1 | inferred (scope discipline) |
| AD-15 | Resumes never company-readable | inferred (privacy-conservative default) |

Every **inferred** decision is flagged as such precisely so a reviewer can override it without archaeology — each entry states the options considered and the reasoning, so disagreeing with the conclusion doesn't require re-deriving the question.
