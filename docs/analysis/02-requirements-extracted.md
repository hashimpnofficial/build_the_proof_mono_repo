# Extracted Requirements

Every in-scope requirement pulled from the authoritative source documents, given a stable ID. These IDs are referenced by the gap analysis, the feature specs, the business rules, and every implementation ticket.

**Sources**

| Document | Weight |
|---|---|
| `Build_The_Proof_Dashboard_Flow_Structure_v2.docx` | **Authoritative.** Defines the module structure, nav groups, and page inventory |
| `Build_The_Proof_Dashboard_Flow_Structure_Detailed.pdf` | Supporting. Earlier, more granular page inventory; used where v2 collapses several pages into one |
| `Build_The_Proof_Dashboard_Flow_Structure.pdf` | Supporting. Same content as the Detailed PDF in a nav-flow layout |
| `build-the-proof-prd_v1_2.md` | **Superseded** for lifecycle. Mined only for detail v2 is silent on (file types, size limits, SLA concept) |

**ID prefixes** — `PB-*` Proof Builder · `CO-*` Company Management.

**Priority** — `P0` module cannot ship without it · `P1` module is incomplete without it · `P2` valuable, deferrable.

---

## Proof Builder — 19 requirements

### Source: v2 § "Proof Builder Dashboard → My Work > Proofs" (9 pages)

> All Proofs · Create Proof · Draft Proofs · Under Review · Verified Proofs · Featured Proofs · Archived Proofs · Proof Templates · Proof Analytics

### Source: v2 § "Proof Builder Dashboard → Career > Career Profile" (7 pages)

> Public Profile · Career Passport · Skills · Experience · Resume · Verification · Privacy

### Source: v2 § "Cross-Dashboard Flows → 1 · Proof Creation & Verification Flow"

> Proof Builder: Create Proof → Submit for Review → Mentor: Review Queue → Approve / Request Revision → Proof Builder: Verified Proof appears in Career Profile & Portfolio → Company: Talent Search surfaces the verified proof

---

| ID | Requirement | Priority | Source |
|---|---|---|---|
| **PB-01** | A builder can create a proof through a wizard: choose a skill/category, describe the work, describe the outcome. A proof starts in `DRAFT`. | P0 | v2 *Create Proof* |
| **PB-02** | A builder can attach evidence **files** to a proof (documents, images, decks, archives). Files are stored in object storage, not in the database. | P0 | v2 *Create Proof* "attach evidence"; PRD v1.2 FR-6.2 for types/limits |
| **PB-03** | A builder can attach evidence **links** to a proof (GitHub repo, live URL, document link). Links and files are the same conceptual list. | P0 | PRD v1.2 FR-6.1 |
| **PB-04** | A builder can edit a proof while it is in an editable state (`DRAFT`, `REVISION_REQUESTED`). Editing a proof in any other state is rejected. | P0 | v2 *Draft Proofs*; firestore.rules proof update rule |
| **PB-05** | A builder can delete their own proof **only** while it is `DRAFT`. Non-draft proofs are archived, never deleted. | P0 | firestore.rules proof delete rule |
| **PB-06** | A builder can submit a proof for review. The proof moves `DRAFT → SUBMITTED` and enters the review queue. Submission is gated by a completeness check. | P0 | v2 *Under Review*; Cross-Dashboard Flow 1 |
| **PB-07** | A reviewer can claim a submitted proof, moving it `SUBMITTED → UNDER_REVIEW`. Only one reviewer may hold a proof at a time. | P0 | v2 *Under Review*; Mentor § *Review Queue* |
| **PB-08** | A reviewer can decide a proof under review: **verify** (→ `VERIFIED`), **request revision** (→ `REVISION_REQUESTED`), or **reject** (→ `REJECTED`). A decision reason is mandatory for revision and rejection. | P0 | v2 Mentor § *Verified / Revision Requested / Rejected* |
| **PB-09** | A builder can edit and resubmit a proof in `REVISION_REQUESTED`, returning it to `SUBMITTED`. Each cycle is recorded. | P0 | v2 Mentor § *Revision Requested*; Flow 1 "Request Revision" |
| **PB-10** | A verified proof can be **featured** (pinned to the top of the portfolio) and unfeatured. Only a verified proof may be featured. | P1 | v2 *Featured Proofs* "pinned to the top of the portfolio" |
| **PB-11** | A proof can be **archived** (hidden from public view but kept on record) and restored. | P1 | v2 *Archived Proofs* |
| **PB-12** | A builder sees a full, filterable, sortable, paginated list of every proof they have created. | P0 | v2 *All Proofs* "full, filterable list of every proof ever created" |
| **PB-13** | The proof list supports status-scoped views corresponding to the v2 nav pages: Draft, Under Review, Verified, Featured, Archived. These are filters on one endpoint, not separate resources. | P0 | v2 nav pages *Draft / Under Review / Verified / Featured / Archived Proofs* |
| **PB-14** | **Proof Templates** — reusable starting formats for common proof types (project write-up, case study, code sample). A builder can create a proof from a template. | P1 | v2 *Proof Templates*; Detailed PDF names the three formats |
| **PB-15** | **Proof Analytics** — per-proof and aggregate metrics: views, saves, and verification rate. | P1 | v2 *Proof Analytics* "views, saves, and verification-rate performance" |
| **PB-16** | Verified and featured proofs are publicly readable at a stable slug URL, and appear in a public, filterable proof directory. Non-public states are never exposed. | P0 | v2 Flow 1 "Company: Talent Search surfaces the verified proof"; PRD v1.2 FR-10.1 |
| **PB-17** | A builder maintains a profile: personal details, professional details, headline, bio, location, availability, tagged skills, experience entries, education entries, social links. Skills are backed by verified proofs. | P0 | v2 *Public Profile / Skills / Experience*; Detailed PDF § *Profile* |
| **PB-18** | A builder can upload a resume tied to the profile. A resume is private by default and never part of the public evidence trail. | P1 | v2 *Resume*; storage.rules resume path |
| **PB-19** | A builder controls what is visible publicly versus to companies only (**Privacy**), and sees a **Profile Strength** completeness score with prompts to fill gaps. | P1 | v2 *Privacy*; v2 Home § *Profile Strength* |

### Explicitly out of scope for this module

| v2 page | Reason |
|---|---|
| Career Passport | Depends on the Certificate Service — Certificates are out of scope |
| Verification (identity/education) | Belongs to the shared Verification Engine, a separate module |
| Achievements, Badges, Milestones, Leaderboards | Gamification module |
| My Work > Programs, My Work > Challenges | Programs and Challenges modules |
| Community, Insights (beyond proof analytics), Account | Messaging, Analytics Platform, and Billing modules |

---

## Company Management — 27 requirements

### Source: v2 § "Company Dashboard → Company Profile" (7 pages)

> Company Details · Team Members · Recruiters · Offices · Branding · Career Page · Verification

### Source: v2 § "Company Dashboard → Jobs" (7 pages)

> All Hiring · Create Opportunity *(with a role-type picker: full-time, part-time, internship, apprenticeship, freelance, contract, campus, graduate, remote, walk-in)* · Drafts · Published · Closed · Archived · Opportunity Types *(one filterable view across all role types, replacing nine separate type pages)*

### Source: v2 § "Company Dashboard → Pipeline" (9 pages)

> Applied · Proof Review · Qualified · Shortlisted · Assessment · Interview · Offer · Hired · Rejected

### Source: v2 § "Company Dashboard → Candidates" (partial)

> All Applicants · New Applications · Proof Submitted

### Source: v2 § "Super Admin → Companies"

> All Companies · Pending / Verified · Recruiters

### Source: v2 § "Cross-Dashboard Flows → 2 · Hiring & Placement Flow"

> Company: Create Opportunity → Proof Builder: discovers via Career > Opportunities → Company: Pipeline moves Applied → Proof Review → Qualified → Shortlisted → Assessment → Interview → Offer → Proof Builder: Career > Applications mirrors status through to Hired

---

### Organisation

| ID | Requirement | Priority | Source |
|---|---|---|---|
| **CO-01** | A company account can be created. The creating user becomes its `OWNER`. A user may belong to more than one company. | P0 | derived — no company entity exists today |
| **CO-02** | A company maintains its details: legal name, display name, description, industry, size band, website, founded year. | P0 | v2 *Company Details* "name, description, industry, size" |
| **CO-03** | A company has a unique, immutable-after-first-publish slug and public **career page** settings (headline, about, whether the page is live). | P1 | v2 *Career Page* "public-facing jobs page hosted on the platform" |
| **CO-04** | A company maintains **branding**: logo and brand colours, used on its public career page and opportunity listings. | P1 | v2 *Branding* |
| **CO-05** | A company maintains a list of **offices** — physical locations with address, city, country, and a primary/HQ flag. | P1 | v2 *Offices* |

### Team

| ID | Requirement | Priority | Source |
|---|---|---|---|
| **CO-06** | A company lists its **team members** — every user with dashboard access, their role, and their status. | P0 | v2 *Team Members* "staff accounts with dashboard access" |
| **CO-07** | A company admin can **invite** a user to the company by email, with a role, producing a time-limited invitation token. | P0 | derived from CO-06 — accounts must be creatable somehow |
| **CO-08** | An invitee can **accept** an invitation; an admin can **revoke** a pending one. Expired invitations cannot be accepted. | P0 | derived from CO-07 |
| **CO-09** | Company membership carries a role — `OWNER`, `ADMIN`, `RECRUITER`, `HIRING_MANAGER`, `VIEWER` — which determines what the member can do. **Recruiters** are a first-class, separately listable role. | P0 | v2 *Recruiters* "recruiter-specific accounts and permissions" |
| **CO-10** | A member can be removed, and ownership can be transferred. A company must always have exactly one `OWNER`, and the last owner cannot be removed. | P0 | derived from CO-09 |

### Verification and administration

| ID | Requirement | Priority | Source |
|---|---|---|---|
| **CO-11** | A company can **submit for verification**, attaching supporting documents. The company moves `UNVERIFIED → PENDING`. | P0 | v2 *Verification* "company verification/legitimacy status" |
| **CO-12** | A platform admin can **approve** or **reject** a pending verification, with a mandatory reason on rejection. Approval moves the company to `VERIFIED`. | P0 | v2 Super Admin § *Pending / Verified* |
| **CO-13** | A platform admin can **suspend** and reinstate a company. A suspended company's opportunities are withdrawn from public listings. | P1 | v2 Super Admin § *Suspended Users* (applied to companies) |
| **CO-14** | A platform admin can list and filter all companies by verification status. | P1 | v2 Super Admin § *All Companies*, *Pending / Verified* |

### Opportunities

| ID | Requirement | Priority | Source |
|---|---|---|---|
| **CO-15** | A company can create an **opportunity** as a draft. | P0 | v2 *Create Opportunity*, *Drafts* |
| **CO-16** | An opportunity carries a **role type** from a fixed set of ten: full-time, part-time, internship, apprenticeship, freelance, contract, campus, graduate, remote, walk-in. | P0 | v2 *Create Opportunity* role-type picker — the ten types are enumerated verbatim in v2 |
| **CO-17** | An opportunity carries title, description, responsibilities, requirements, required skills, location and work mode, compensation range, currency, experience level, headcount, and an application deadline. | P0 | derived from CO-15/16 and the Detailed PDF's per-type pages |
| **CO-18** | A company can **publish** an opportunity, making it visible to candidates. Publishing is gated on company verification and on the opportunity being complete. | P0 | v2 *Published* "live opportunities visible to candidates" |
| **CO-19** | A company can **close** an opportunity — it stops accepting applications but stays visible in the company's records and its pipeline remains workable. | P0 | v2 *Closed* "opportunities no longer accepting applications" |
| **CO-20** | A company can **archive** a closed opportunity and restore it. | P1 | v2 *Archived* "old opportunities kept for record" |
| **CO-21** | A company sees one filterable opportunity list covering every state and every role type — **not** nine separate type pages. | P0 | v2 *Opportunity Types* "one filterable view across all role types, replacing nine separate type pages" |
| **CO-22** | Published opportunities from verified, unsuspended companies are publicly listable and readable at a stable slug URL. | P0 | v2 Flow 2 "Proof Builder discovers via Career > Opportunities" |

### Applications and pipeline

| ID | Requirement | Priority | Source |
|---|---|---|---|
| **CO-23** | A builder can **apply** to a published opportunity. An application enters at stage `APPLIED`. A builder may apply at most once per opportunity. | P0 | v2 Flow 2; v2 Pipeline § *Applied* |
| **CO-24** | An application may carry **attached proofs**. An attached proof must be `VERIFIED` or `FEATURED` and must be owned by the applicant. | P0 | v2 Flow 2 "sourced via Talent Search"; Pipeline § *Proof Review* |
| **CO-25** | An application moves through nine pipeline stages: `APPLIED → PROOF_REVIEW → QUALIFIED → SHORTLISTED → ASSESSMENT → INTERVIEW → OFFER → HIRED`, with `REJECTED` reachable from any active stage. Every transition is recorded with actor, timestamp, and optional note. | P0 | v2 Pipeline (9 pages, verbatim stage names) |
| **CO-26** | A company sees applications filtered by opportunity, stage, and recency, including the v2 shortcut views **All Applicants**, **New Applications**, and **Proof Submitted**, plus per-stage counts. | P0 | v2 Candidates § *All Applicants / New Applications / Proof Submitted*; Pipeline pages |
| **CO-27** | A builder sees their own applications with the mirrored stage, matching the v2 Proof Builder page set: All, Submitted, Proof Review, Qualified, Shortlisted, Assessment, Interview, Outcome. | P0 | v2 Proof Builder § *Career > Applications* (8 pages); Flow 2 "Applications mirrors status" |

### Explicitly out of scope for this module

| v2 page group | Reason |
|---|---|
| Candidates > Search Builders, Smart Filters, Saved Searches, Saved Candidates | Universal Search service |
| Interviews (4 pages) | Scheduling module — the `INTERVIEW` **stage** is in scope; interview scheduling is not |
| Offers & Employees (4 pages) | Offer-document module — the `OFFER` and `HIRED` **stages** are in scope |
| Campus Hiring (5 pages) | Depends on the Partner module |
| Challenges (7 pages) | Challenges module |
| Analytics (7 pages) | Analytics Platform — per-stage **counts** are in scope via CO-26; trend analytics is not |
| Account > Billing & Subscription | Billing module |
| Dashboard (8 pages) | Composed entirely of reads already provided by CO-21 and CO-26 |

---

## Cross-cutting requirements

These are not module features but are prerequisites both modules depend on. They are specified here because no existing system provides them.

| ID | Requirement | Priority |
|---|---|---|
| **X-01** | User identity: registration, login, token refresh, current-user lookup. Passwords hashed with argon2id. | P0 |
| **X-02** | Platform roles (`BUILDER`, `MENTOR`, `PARTNER`, `COMPANY_USER`, `ADMIN`) with route-level enforcement. Users cannot alter their own role. | P0 |
| **X-03** | Request validation on every endpoint, with a single, uniform error envelope. | P0 |
| **X-04** | S3-compatible object storage with presigned uploads, MIME and size enforcement, and a swappable driver. | P0 |
| **X-05** | A shared skill taxonomy — skills belong to categories and are referenced by proofs, builder profiles, and opportunities. | P0 |
| **X-06** | An audit log recording every privileged and state-changing action, with actor, entity, before/after, and timestamp. | P1 |

---

## Requirement count

| Group | Count |
|---|---:|
| Proof Builder (`PB-01`…`PB-19`) | 19 |
| Company Management (`CO-01`…`CO-27`) | 27 |
| **Module total** | **46** |
| Cross-cutting (`X-01`…`X-06`) | 6 |
| **Grand total** | **52** |
