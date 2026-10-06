# Glossary

Domain vocabulary for this specification. Read this if "proof", "builder", "opportunity", or any status name is ambiguous.

---

## Platform concepts

**Proof** — a single piece of real work, described in a structured way (challenge, contribution, outcome), backed by evidence (files or links), and — once verified — a public, shareable credential. The atomic unit the whole platform exists to produce. Not a portfolio item: a portfolio item shows *what was made*; a proof answers *what problem existed, what this person did, and what changed*.

**Proof Builder** — (1) as a platform role/persona: a person creating proofs (`BUILDER` in `PlatformRole`, called `"user"` in the old system). (2) As the module name: the module covering proof creation, lifecycle, and portfolio. Context disambiguates which is meant.

**Builder** — shorthand for a person with the `BUILDER` platform role. Interchangeable with "Proof Builder" as a persona in prose.

**Evidence** — a file or link attached to a proof, proving the work described actually happened. Modeled as one unified, ordered list (`ProofFile`, distinguished by `kind: FILE | LINK`).

**Verification** — the act of a human reviewer (a Mentor, or a platform Admin) examining a proof and deciding whether it meets the bar. Distinct from *identity/education verification* (a different, out-of-scope concept belonging to the shared Verification Engine).

**Reviewer** — whoever is performing verification: a `MENTOR` or an `ADMIN`. The Proof Builder module exposes the transitions a reviewer needs (claim, verify, request revision, reject) without owning the reviewer's queue, workload, or SLA — that's a future Mentor module's job.

**Skill** — a taxonomy entry (e.g. "TypeScript", "Campaign Strategy"), belonging to a `SkillCategory`, referenced by ID from proofs, builder profiles, and opportunities. Never free text.

**Skill Category** — a top-level grouping of skills (e.g. Marketing, Programming, Finance). Admin-managed, seeded with three launch categories, not a fixed enum.

**Portfolio** — the public view of a builder: their profile plus their `VERIFIED`/`FEATURED` proofs, subject to their profile's visibility tier.

**Profile Strength** — a server-computed 0–100 completeness score for a builder's profile, with named unmet criteria.

**Proof Template** — a reusable authoring structure (e.g. "Case Study") that pre-fills prompts for a new proof's narrative fields. Shapes the create form only; the resulting proof is ordinary.

---

## Proof lifecycle states

| State | Plain meaning |
|---|---|
| `DRAFT` | being written, private, editable |
| `SUBMITTED` | sent for review, waiting for a reviewer to claim it |
| `UNDER_REVIEW` | a specific reviewer has claimed it and is evaluating it |
| `VERIFIED` | a reviewer approved it — now a public credential |
| `REVISION_REQUESTED` | a reviewer sent it back with required changes |
| `REJECTED` | a reviewer declined it — terminal, no redraft path |
| `FEATURED` | a verified proof the builder has pinned to the top of their portfolio (max 6) |
| `ARCHIVED` | hidden from public view, evidence retained, restorable |

Full transition table: [`workflows/proof-lifecycle.md`](workflows/proof-lifecycle.md).

---

## Company Management concepts

**Company** — an organisation with an identity on the platform (not a person, not a login). Owns opportunities and applications. Has a verification status.

**Company Member** — the join between a `User` and a `Company`, carrying a company-scoped role (`OWNER`/`ADMIN`/`RECRUITER`/`HIRING_MANAGER`/`VIEWER`). A person may be a member of several companies with different roles in each.

**Platform role vs. Company role** — two independent dimensions. *Platform role* (`COMPANY_USER`, etc.) says "this person may access company-facing features at all." *Company role* (`OWNER`, `RECRUITER`, etc.) says "what may this person do inside *this specific* company." A `COMPANY_USER` with no `CompanyMember` row anywhere has no company powers at all.

**Recruiter** — a company member with `CompanyRole = RECRUITER`: can manage opportunities and work the full pipeline, but not company settings or team. Not a separate resource — `GET /companies/:id/members?role=RECRUITER` *is* the recruiter list.

**Hiring Manager** — a company member with resource-scoped power: can act on the pipeline only for opportunities where they're the named `hiringManagerId`. Ranks below `RECRUITER` generally, but has this one carve-out.

**Verification** *(company sense)* — the process by which a platform admin confirms a company is a real, legitimate organisation before it may publish opportunities. Distinct from *proof verification* (a reviewer approving a builder's work) — same English word, two unrelated platform concepts. Context always disambiguates.

**Opportunity** — a job, internship, or gig posting. One of ten `OpportunityType` values. Has its own publish lifecycle independent of the company's verification status (drafting is ungated; publishing requires the company be `VERIFIED`).

**Work Mode** — where the work happens: `ON_SITE`, `HYBRID`, `REMOTE`. Distinct from `OpportunityType`, even though `REMOTE` also appears as a type value (see `AD-07` in [`assumptions-and-decisions.md`](assumptions-and-decisions.md)).

**Application** — one builder's candidacy for one opportunity. The record that ties the two modules together — it may carry attached, verified proofs as evidence.

**Pipeline / Pipeline Stage** — the nine-stage journey an application moves through: `APPLIED → PROOF_REVIEW → QUALIFIED → SHORTLISTED → ASSESSMENT → INTERVIEW → OFFER → HIRED`, with `REJECTED` reachable from any active stage.

**Career Page** — a company's public-facing page listing its open opportunities, reachable only when the company is `VERIFIED`, not suspended, and has explicitly turned it on (`isCareerPageLive`).

---

## Opportunity lifecycle states

| State | Plain meaning |
|---|---|
| `DRAFT` | being written, not visible to candidates |
| `PUBLISHED` | live, accepting applications |
| `CLOSED` | no longer accepting new applications, but its existing pipeline stays fully workable |
| `ARCHIVED` | closed and put away, read-only |

There is no `CLOSED → PUBLISHED` transition — reposting uses `duplicate` instead. Full detail: [`features/company/04-opportunity-management.md`](features/company/04-opportunity-management.md).

---

## Application pipeline stages

| Stage | Plain meaning |
|---|---|
| `APPLIED` | application received |
| `PROOF_REVIEW` | the company is looking at the attached proof(s) |
| `QUALIFIED` | passed an initial screen |
| `SHORTLISTED` | advanced to serious consideration |
| `ASSESSMENT` | a skills test or take-home assignment is out |
| `INTERVIEW` | an interview is scheduled or has happened (no interview-scheduling entity exists — this is a pipeline position, not a calendar event) |
| `OFFER` | an offer has been extended (no offer-letter entity exists) |
| `HIRED` | offer accepted — terminal |
| `REJECTED` | declined — terminal, reachable from any active stage |

Full transition table: [`workflows/application-pipeline.md`](workflows/application-pipeline.md).

---

## Company verification states

| State | Plain meaning |
|---|---|
| `UNVERIFIED` | default; cannot publish opportunities |
| `PENDING` | submitted, awaiting an admin decision |
| `VERIFIED` | approved; may publish |
| `REJECTED` | declined, with a reason; may resubmit |

**Suspension** (`isSuspended`) is a *separate* boolean, not a fifth verification state — a suspended company keeps its `VERIFIED` status (doesn't need to re-verify) but is hidden from public listings until reinstated.

---

## Technical/architectural terms

**Actor** — the authenticated caller's identity as loaded by middleware: `{ userId, platformRole, memberships[] }`. Passed by value into services; services never see the raw HTTP request.

**Module seam** — a deliberately narrow, single-function boundary between two otherwise-independent modules. The only one in this system is `getAttachableProof()`, connecting Applications (Company module) to Proofs (Proof Builder module).

**Public mapper / public projection** — a function that builds an API response for anonymous or non-owner callers by constructing an explicit new object (never spreading the database entity), guaranteeing private fields cannot leak by accident when a model gains a new column.

**Snapshot** *(in application-proof attachment context)* — a copy of a proof's title/summary/slug/verification-date, frozen at the moment it's attached to an application, so the company always sees what was actually submitted even if the live proof later changes or is archived.

**State machine / transition table** — the pattern used for both the proof lifecycle and the pipeline: legal transitions declared as data (`PROOF_TRANSITIONS`, `APPLICATION_TRANSITIONS`), not scattered `if` statements — so "what's allowed from here" is answerable by reading one table.

**Policy function** — a pure `(actor, resource) → boolean` predicate encoding one authorization rule. Testable in isolation, with no I/O.

**Business rule (`BR-*`)** vs. **Validation rule (`VR-*`)** — a business rule governs *whether an action is allowed given the system's current state* (e.g. "a proof owner can never reach VERIFIED"); a validation rule governs *whether a single request is well-formed* (e.g. "title must be 5–160 characters"). See [`architecture/validation-and-errors.md`](architecture/validation-and-errors.md) §1 for why these are kept structurally separate.

---

## Naming history — old term → new term

For anyone cross-referencing the old codebase against this specification.

| Old | New | Why |
|---|---|---|
| `"user"` (role) | `BUILDER` | v2 calls this persona "Proof Builder" throughout |
| `"admin"` / `"super-admin"` | `ADMIN` | the old system had two divergent vocabularies for one role; see AD-13 |
| `"company"` (role) | `COMPANY_USER` | disambiguates the platform role from the company-membership role |
| `profiles` (Firestore collection) | `users` + `builder_profiles` / `companies` | one polymorphic document split into real entities; see AD-08 in the old system's terms, C-08 in conflicts |
| `Proof.badge` | *(removed)* | see AD-04 |
| `Proof.status: "Pending Verification"` | `SUBMITTED` | |
| `Proof.status: "Changes Requested"` | `REVISION_REQUESTED` | |
| `Proof.status: "Published"` | folded into `VERIFIED` | see AD-03/C-01 |
| `Proof.likes` | `ProofSave` (derived count) | replaces a freely client-writable counter; see BR-32 |
| `Proof.views` | `ProofMetric.viewCount` (derived from `ProofView` rows) | same reasoning |
