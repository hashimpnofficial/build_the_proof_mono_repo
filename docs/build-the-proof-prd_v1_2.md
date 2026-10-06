Product Requirements Document

Build The Proof --- Phase 1 MVP (First 1,000 Proof Builders)

Document version: 1.2 Status: Implementation-ready draft Owner: Product
Management

Changelog (v1.1 → v1.2)

Verification now splits into two distinct paths, based on how the Proof
originated:

Training Proofs (Flow 2 --- enrolled in a Program, whether Build The
Proof's own training or a Partner Institution's) → Mentor Verification.
Unchanged from v1.1: a Mentor must claim the Proof, an AI-assisted
report is generated to support the Mentor's decision, and only a
Mentor's "Approved" decision can move the Proof to Verified/Published.
Badge: "Mentor Verified."

Showcase Proofs (Flow 1 --- existing work uploaded by a user who is not
submitting it as part of a Program enrollment) → AI Verification only.
These Proofs are evaluated by the AI service alone; there is no Mentor
step. The AI's confidence score determines the outcome directly
(auto-publish at/above the configured threshold, automatic "Changes
Requested" with feedback below it), with an Admin manual-review fallback
after repeated failed attempts, since there is no human mentor in this
loop to catch edge cases. Badge: "AI Verified."

A user who is enrolled in a Program always goes through Mentor
Verification for the Proof/Project tied to that enrollment --- even if
the resulting work resembles "showcase-style" existing material ---
because Mentor Verification is keyed off Program enrollment (program_id
present, source_flow = training), not off the nature of the content.
Only Proofs with no Program association (source_flow = showcase) use the
AI-only path.

Both paths still honor the standing principle that AI is used only
within Proof Verification (never as a pre-verification gate and never
shown to the Proof owner as a raw report outside of a verification
outcome) --- it's just that "Proof Verification" for Showcase Proofs is
now entirely AI-driven, while for Training Proofs it remains
Mentor-driven with AI assistance.

All v1.0/v1.1 changes (training delivery via Partner Institutions or
Build The Proof's own training; AI scoped to Verification) remain in
effect. Sections below are updated wherever this split touches them;
unaffected sections are carried over unchanged.

1.  Executive Summary

Build The Proof is a Proof Infrastructure Platform that replaces
resumes, certificates, and static portfolios with verified, evaluated,
real work. Users become "Proof Builders" by publishing at least one
Proof that has been verified --- either by AI alone (existing-work
Showcase Proofs) or by a human Mentor assisted by AI (Training Proofs).

Phase 1 MVP focuses on a single measurable outcome: acquire the first
1,000 verified Proof Builders across three launch categories ---
Marketing, Programming, and Finance --- through two parallel acquisition
flows, each with its own verification path:

Flow 1 (Showcase): users with existing work, not tied to a Program,
upload it and it is evaluated and verified by AI alone; it publishes
automatically once it clears the AI confidence threshold, or returns to
the user with AI feedback if it doesn't.

Flow 2 (Training): users with no existing proof join a structured
Program --- delivered either online or offline through a Partner
Institution, or through Build The Proof's own training --- made of
Workshops and Assignments, submit a Project, and it is Mentor-Verified
(with an AI-assisted report as the Mentor's input) before it publishes.

The MVP scope includes the full content hierarchy (Category → Program →
Workshop → Assignment/Proof), a Partner Institution management layer, a
Proof Showcase and Proof Upload pipeline with AI-only Verification, a
Mentor Verification workflow with AI-assisted evaluation built in for
Training Proofs, defined verification states for both paths, public
Proof Builder profiles with distinct "AI Verified" / "Mentor Verified"
badges, a searchable/filterable public Proof directory, dashboards for
each role, notifications across four channels, and certificate issuance
on verification.

This document is implementation-ready: it defines database schema, API
contracts, UI screens and components, validation rules,
roles/permissions, business rules, both Verification workflows as
explicit state machines, acceptance criteria, edge cases, security and
performance requirements, and a sprint plan.

2.  Problem Statement

Resumes and certificates are self-reported and unverifiable; hiring
companies and mentors cannot trust claimed skills without third-party
corroboration.

Portfolios are unstructured, inconsistent in quality, and not evaluated
against any standard --- a portfolio proves activity, not competence.

Bootcamps and courses issue completion certificates that measure
attendance, not skill; there is no consistent evaluation layer between
"did the course" and "can do the job."

Learners with no existing work (students, career switchers) have no
low-friction path to produce a first piece of credible, Mentor-verified
proof --- and no consistent way to access quality training, whether that
training comes from a specialist Partner Institution or from Build The
Proof directly.

People with existing work have no fast, low-friction way to get it
evaluated at all if a full Mentor review isn't warranted for every
submission --- AI-only verification gives them a quick, scalable first
pass.

Companies sourcing talent have no single destination to find people with
independently evaluated, verified real-world proof of skill in a
specific category.

Mentors who want to validate talent have no lightweight structured
system to review submissions, informed by AI-assisted evaluation, and
issue verifiable endorsements --- and shouldn't be a bottleneck for
every single existing-work upload when AI alone can handle first-pass
screening for that segment.

3.  Vision

A world where skill is proven through demonstrated work --- verified
either by AI alone for quick existing-work screening, or through a
transparent Mentor-led, AI-assisted process for structured training
outcomes --- and portable as a public, shareable credential, starting
with helping the first 1,000 people become verified Proof Builders.

4.  Objectives (Phase 1)

5.  Success Metrics

North Star Metric: Number of Verified Proof Builders (users with ≥1
Published Proof, AI-Verified or Mentor-Verified).

6.  Business Goals

Validate that a dual verification model --- AI-only for existing-work
screening, Mentor-led + AI-assisted for structured training outcomes ---
produces trustworthy, differentiated credentials at low marginal cost
while keeping Mentor capacity focused where human judgment adds the most
value.

Build the initial supply-side (Proof Builders + published Proofs)
required before opening demand-side (Company hiring) in Phase 3.

Establish Mentor engagement as a scalable, lightly-compensated or
reputation-based review workforce, reserved for Training Proofs rather
than spread thin across every Showcase upload.

Prove the content/curriculum model (Category → Program → Workshop),
including both Partner-Institution-delivered and
Build-The-Proof-delivered training, is reusable across future categories
(Phase 2).

Generate defensible data (AI-only outcomes, AI-assisted Mentor
decisions) to improve the AI evaluation rubric over time, including
calibrating the Showcase auto-publish threshold against Mentor judgment
observed in the Training path.

Establish a public, SEO-indexable Proof directory that becomes an
organic acquisition channel.

Build a repeatable Partner Institution onboarding motion alongside Build
The Proof's own training catalog, so category expansion in Phase 2 does
not require Build The Proof to author every Program itself.

6A. Monetization & Revenue Model --- new

Primary revenue source: Program enrollment fees, paid by learners at the
point of enrolling in a Program (Flow 2 --- whether delivered by a
Partner Institution or by Build The Proof's own training). Showcase
(Flow 1) uploads are not a direct revenue source in Phase 1; they exist
primarily to build supply-side volume and public discoverability
(Section 6, goal 2).

Mentor compensation: Mentors are compensated under a revenue-sharing
concept, tied to enrollment-fee revenue generated by the Training Proofs
they verify, rather than a flat per-review fee. Exact share percentages
and payout mechanics are to be defined in a follow-up finance/ops
workstream; this section establishes the model, not the specific rates.
This revenue-sharing concept, along with a Mentor's accrued earnings, is
surfaced in the Mentor Dashboard (Section 9, Section 10.13).

Partner Institution split: Revenue from Program enrollment fees is split
with each Partner Institution at a negotiated, per-institution rate
rather than a single fixed platform-wide split --- reflecting
differences across institutions in category, delivery mode, and program
cost structure. Programs delivered directly by Build The Proof are not
subject to this split. This revenue split, and the Partner Institution's
accrued earnings, are surfaced in the Partner Institution Dashboard
(Section 9).

7.  User Personas

(Unchanged from v1.1 --- Student, Graduate, Professional, Mentor,
Company, Partner Institution, Admin --- except as noted.)

7.3 Professional (updated)

Entry point: Flow 1 (Showcase) --- typically has existing work to
upload, not tied to a Program enrollment; goes through AI Verification
only.

Key needs: Fast upload, a quick and credible AI-driven evaluation with
actionable feedback if it falls short, clean public profile.

7.4 Mentor (updated)

Pain point: Reviewing unstructured work is slow; needs a structured
rubric and an AI-assisted analysis, generated as part of the
verification step, to speed decisions --- and needs their queue limited
to Training submissions, where their judgment is required, rather than
every existing-work upload.

Key needs: A queue containing only Training (Flow 2) submissions, an
AI-assisted report as a starting point within the verification screen,
lightweight approve/reject/request-changes actions, audit trail.

8.  User Journey

8.1 Flow 1 --- Proof Showcase Journey (AI Verification only)

Visitor lands on Landing Page → clicks "Showcase Existing Work."

Signs up / logs in.

Selects a Category (Marketing / Programming / Finance).

Navigates to Proof Showcase → clicks "Upload Existing Project."

Uploads Proof Files (documents, links, repos, images, decks) + fills
Proof metadata form (title, description, skills tagged, category). No
Program tag is applicable here --- a Showcase Proof by definition is not
associated with a Program enrollment.

Proof is submitted and enters AI Verification --- the system runs an
AI-assisted analysis (confidence score + structured feedback)
automatically; there is no Mentor step.

Two outcomes:

7a. Confidence score meets or exceeds the configured auto-publish
threshold → Proof transitions directly to "Verified" (AI Verified) →
auto-publishes → Certificate generated.

7b. Confidence score is below the threshold → Proof transitions to
"Changes Requested" with the AI's feedback attached → user edits and
resubmits → back to step 6 (AI Verification re-runs).

If a Showcase Proof fails AI Verification repeatedly (see Section 18,
rule 13), it is flagged to Admin for manual disposition --- Admin may
manually verify, manually reject, or route it into Mentor Verification
as an exception; this is the only circumstance in which a Mentor ever
sees a Showcase Proof.

User becomes a Proof Builder; profile updated; notification sent
(email/push/in-app).

8.2 Flow 2 --- Training Program Journey (Mentor Verification,
AI-assisted)

Updated 5-step flow: (1) enroll in a Workshop/Program, (2) participate
in the Workshop/Bootcamp, (3) build the Proof through the
training/bootcamp program with Mentor help, (4) showcase the built Proof
on the Build The Proof website, (5) Mentor verifies the Proof --- with a
Resubmit option if issues are found. Detailed steps below.

Visitor lands on Landing Page → clicks "Start Training" / "I have no
existing proof."

Signs up / logs in.

Step 1 --- Enroll: Selects a Category → browses Programs
(Workshops/Bootcamps) within it. Each Program is labeled with its
provider (a named Partner Institution, a Mentor-run Program, or "Build
The Proof") and its delivery mode (Online or Offline) → enrolls in a
Program.

Step 2 --- Participate: Attends Workshops/Bootcamp sessions within the
Program --- delivered online (live/recorded session) or offline
(in-person session at a Partner Institution or Build The Proof venue),
sequential or flexible per Program config.

Step 3 --- Build the Proof (Mentor-assisted): Completes Assignments tied
to each Workshop and builds the Project (the culminating Proof artifact,
source_flow = training, program_id set) --- Mentors are available to
guide and support the learner while the Proof is being built during the
training/bootcamp, ahead of the separate Mentor Verification step.

Step 4 --- Showcase: At the Program's final Workshop(s), the learner
submits the Project, showcasing the built Proof on the Build The Proof
website. The Proof enters the Mentor Verification Queue ("Pending
Verification"); Mentor Verification is mandatory for every Training
Proof, without exception.

Step 5 --- Mentor Verify: A Mentor claims the Proof. As part of the
review, AI-assisted analysis (confidence score + feedback) is generated
and shown to the Mentor as a starting point --- never as a substitute
for the Mentor's judgment, and never able to auto-publish on its own in
this flow. The Mentor checks the Proof for issues and reviews → Approve
/ Changes Requested / Reject.

On Approve → "Verified" (Mentor Verified) → auto-publish → Certificate
(Program completion + verification, attributed to the delivering Partner
Institution, Mentor, or Build The Proof) generated.

If the Mentor finds anything wrong with the Proof → "Changes Requested,"
with a Resubmit option shown to the learner → learner revises the
assignment/project and resubmits → back to Step 5 (re-enters the Mentor
Verification Queue).

On Reject → Rejected, with reason; resubmission allowed after cooldown.

User becomes a Proof Builder.

8.3 Cross-cutting journey notes

The two flows now use two distinct verification state machines (Section
20): AI Verification for Showcase Proofs, Mentor Verification for
Training Proofs. They converge again at the same Public Proof Page,
which displays the appropriate badge ("AI Verified" or "Mentor
Verified").

Users can operate in both flows simultaneously across different
categories/programs --- e.g., a user can have an AI-Verified Showcase
Proof in Marketing and, separately, a Mentor-Verified Training Proof in
Programming from a Partner Institution.

Which path a given Proof takes is determined solely by whether it is
tied to a Program enrollment (program_id present → Mentor Verification)
or not (program_id null → AI Verification) --- never by the content
itself.

Company, Mentor, and Partner Institution journeys are separate and
documented in Sections 7.4--7.6 and 17.

9.  Information Architecture

Home (Landing Page) ├── Categories (index) │ ├── Marketing │ │ ├──
Programs (index) --- filterable by Provider (Partner Institution / Build
The Proof) and Delivery Mode (Online / Offline) │ │ │ ├── Program Detail
(shows provider, delivery mode, location if offline) │ │ │ │ ├──
Workshops (list, sequential) │ │ │ │ │ ├── Workshop Detail │ │ │ │ │ │
├── Assignment(s) │ │ │ │ │ │ └── Live Session info / recording (online)
or Venue info (offline) │ │ │ │ └── Project Submission (final workshop)
→ feeds Mentor Verification │ ├── Programming │ │ └── (same structure) │
└── Finance │ └── (same structure) ├── Proof Showcase │ ├── Upload
Existing Proof (form + file upload) → feeds AI Verification │ ├── My
Proofs (list: draft / ai_reviewing / changes requested / verified /
published --- Showcase; draft / pending verification / under review /
changes requested / verified / published --- Training) │ └── Proof
Detail (private, pre-publish view) ├── Public Proof Directory │ ├──
Search │ ├── Filters (category, program, provider, delivery mode, skill,
verification type: AI Verified / Mentor Verified, date) │ └── Public
Proof Page (per proof, badged AI Verified or Mentor Verified) ├── Proof
Builder Profile (public) │ ├── Verified Proofs list (each tagged AI
Verified or Mentor Verified) │ ├── Certificates │ └── Bio / skills /
categories ├── Dashboard (role-specific) │ ├──
Student/Graduate/Professional Dashboard │ │ ├── My Programs / Progress │
│ ├── My Proofs (Showcase + Training, statuses per their own path) │ │
├── Notifications │ │ └── Certificates │ ├── Mentor Dashboard │ │ ├──
Verification Queue (Training Proofs only) │ │ ├── My Workshops/Bootcamps
(create/edit --- Pending Admin Approval before publish) │ │ ├── Revenue
Share / Earnings │ │ ├── Review History │ │ └── Mentor Profile │ ├──
Partner Institution Dashboard │ │ ├── My Programs / Workshops/Bootcamps
(create/edit, mark Online/Offline --- Pending Admin Approval before
publish) │ │ ├── Revenue Share / Earnings │ │ ├── Learner Roster &
Completion Status │ │ └── Institution Profile │ ├── Company Dashboard │
│ ├── Search & Bookmarks │ │ └── Saved Candidates │ └── Admin Dashboard
│ ├── Content Management (Categories/Programs/Workshops/Assignments) │
├── Program/Workshop Approvals (Partner Institution and Mentor
submissions --- approve to publish) │ ├── Partner Institution Management
│ ├── Mentor Management │ ├── Verification Oversight (both AI
Verification and Mentor Verification queues) │ ├── Analytics │ └── User
Management ├── Notifications Center └── Auth (Login / Signup / Forgot
Password / Verify Email)

10. Functional Requirements

(10.1--10.7, 10.9, 10.13--10.15 unchanged from v1.1 except as noted
below. 10.8 is split into two subsections.)

10.6 Proof Upload (updated)

FR-6.1: Upload form fields: Title (required), Description (required, min
50 chars), Category (required), Skills tags (multi-select, min 1), Proof
Files (1..N: file upload and/or external links --- GitHub repo, live
URL, Google Drive/Doc link), Cover image (optional). (No Program tag
field --- Showcase uploads are, by definition, not tied to a Program.)

FR-6.2: Supported file types: PDF, DOCX, PPTX, XLSX, PNG, JPG, ZIP, and
URL references. Max file size configurable (default 25MB/file, 100MB
total).

FR-6.3: On submit, Proof status = "Draft" → auto-transitions to "AI
Reviewing" and triggers AI Verification (Section 19A) immediately ---
unlike Training Proofs, this happens at submission time, since there is
no Mentor claim step in this path.

FR-6.4: User can save as Draft without submitting for verification.

FR-6.5: User can edit and resubmit a Proof in "Changes Requested" state;
resubmission re-triggers AI Verification.

10.8A AI Verification (Showcase Proofs only) --- new subsection

FR-8A.1: Every Proof with source_flow = showcase (program_id null) is
evaluated exclusively by the AI evaluation service; no Mentor is
assigned or involved.

FR-8A.2: The AI produces: Confidence Score (0--100), structured Feedback
(strengths/weaknesses per rubric dimension), and Suggestions for
improvement.

FR-8A.3: If the Confidence Score is at or above the configured
auto-publish threshold (default 75, configurable per category), the
Proof automatically transitions to Verified → Published, badged "AI
Verified."

FR-8A.4: If the Confidence Score is below the threshold, the Proof
automatically transitions to "Changes Requested" with the AI feedback
shown to the owner; the owner may edit and resubmit, re-triggering AI
Verification.

FR-8A.5: After a configurable number of consecutive "Changes Requested"
outcomes on the same Proof (default 3), the Proof is flagged to the
Admin queue for manual disposition (Section 18, rule 13) rather than
looping indefinitely.

FR-8A.6: If the AI service fails or times out, the Proof is flagged "AI
Verification Failed," retried automatically (max 3), then routed to the
Admin queue for manual triage --- Admin may manually verify, reject, or
trigger a re-run.

FR-8A.7: The AI report (full rubric + feedback) is visible to the Proof
owner directly in this path, since there is no Mentor to gate it ---
this is the one place a raw AI report is user-facing.

10.8B Mentor Verification (Training Proofs only, AI-assisted) --- new
subsection, replaces v1.1's 10.8

FR-8B.1: Every Proof with source_flow = training (program_id present,
from either a Build-The-Proof-owned or Partner-Institution-owned
Program) requires Mentor Verification; there is no AI-only path for
Training Proofs.

FR-8B.2: When a Mentor claims a Training Proof from the Verification
Queue, the system triggers an AI evaluation service call as part of
opening the Mentor Review screen.

FR-8B.3: The AI produces a Confidence Score, structured Feedback, and
Suggestions --- shown only within the Mentor Review screen (never to the
Proof owner directly, and never used to auto-publish).

FR-8B.4: The AI-assisted report is attached to the Proof's proof_reports
record, linked to the specific Verification review it supported.

FR-8B.5: If the AI service fails or times out, the Mentor can still
proceed with a manual decision without the AI report; the system retries
automatically (max 3) in the background and attaches the report if it
later succeeds.

FR-8B.6: Proofs requiring verification enter a Verification Queue,
auto-assigned or claimed by a Mentor matching the Proof's Category. This
queue contains only Training Proofs --- Showcase Proofs never appear
here except in the Admin-triaged exception path (FR-8A.5/8A.6).

FR-8B.7: Mentor views Proof, Proof Files, and the AI-assisted report
side-by-side.

FR-8B.8: Mentor actions: Approve (→ Verified), Request Changes (→ back
to user with comments), Reject (→ Rejected, with reason, resubmission
allowed after cooldown).

FR-8B.9: Mentor can leave inline comments referencing specific Proof
Files/sections.

FR-8B.10: SLA timer visible to Mentor and Admin (flags overdue reviews).

10.10 Public Proof Page (updated)

FR-10.1: Each Published Proof has a unique public URL displaying: title,
description, category/program tag (including provider and delivery mode,
if Training), skills, files/links (previewable where possible), a
confidence score summary (AI-only summary for Showcase; public-safe
summary for Training), a verification-type badge --- "AI Verified" or
"Mentor Verified" --- author (linked to Proof Builder Profile), publish
date, Likes/Comments/Bookmarks.

FR-10.2: Social share buttons (LinkedIn, Twitter/X, copy link).

10.12 Filters (updated)

FR-12.1: Filter Proofs directory by: Category, Program, Provider
(Partner Institution / Build The Proof), Delivery Mode (Online /
Offline), Skill tag, Verification type (AI Verified / Mentor Verified),
Date range.

FR-12.2: Filters are combinable and reflected in the URL (shareable
filtered views).

10.13 Dashboard (updated)

FR-13.3: Mentor dashboard shows: Verification Queue containing Training
Proofs only (sorted by SLA urgency, each item showing whether the
AI-assisted report is ready), review history, approval rate stats.

FR-13.4 (new): Mentor dashboard adds a My Workshops/Bootcamps section
where a Mentor can create/edit a Program (Workshop/Bootcamp); new or
edited Programs enter Pending Admin Approval and are not visible to
learners until an Admin approves them (Section 11.3).

FR-13.5 (new): Mentor dashboard adds a Revenue Share / Earnings view
showing accrued revenue-share amounts from enrollment fees tied to the
Mentor's verified Training Proofs (Section 6A).

FR-13.6 (new): Partner Institution dashboard's My Programs section
supports creating/editing Programs (Workshops/Bootcamps); new or edited
Programs enter Pending Admin Approval and are not visible to learners
until an Admin approves them (Section 11.3); the dashboard also adds a
Revenue Share / Earnings view showing the Institution's negotiated split
of enrollment-fee revenue (Section 6A).

11. User Flow (Detailed State Transitions)

11.1A Showcase Proof lifecycle (AI Verification)

Draft → (submit) → AI Reviewing → (score ≥ auto-publish threshold) →
Verified (AI Verified) → Published (auto) → Certificate Issued → (score
\< threshold) → Changes Requested → (user edits) → AI Reviewing (re-run)
→ (N consecutive Changes Requested, default N=3) → Admin Manual Review →
Admin manually Verifies → Published → Admin manually Rejects → Rejected
→ (cooldown) → Draft (resubmission allowed) → Admin routes to Mentor
Verification (exception path) → joins 11.1B at "Pending Verification"

11.1B Training Proof lifecycle (Mentor Verification, AI-assisted)

Draft → (submit) → Pending Verification → (mentor claims) → Under Review
\[AI-assisted analysis runs here, visible only to the Mentor\] →
(approve) → Verified (Mentor Verified) → Published (auto) → Certificate
Issued → (request changes) → Changes Requested → (user edits) → Pending
Verification (re-enters queue) → (reject) → Rejected → (cooldown period)
→ Draft (resubmission allowed)

11.2 Enrollment/Program flow

Not Enrolled → Enrolled → Workshop In Progress → Workshop Complete
(repeats per workshop) → All Workshops Complete → Project Submission
Required → Project Submitted → (feeds into Training Proof lifecycle
11.1B, tagged to Program, Provider, and Delivery Mode) → Program
Complete (after Proof Verified) → Certificate (Program) Issued,
attributed to Provider

11.3 Partner Institution / Mentor Program flow (updated)

Both Partner Institutions and Mentors can create a Program
(Workshop/Bootcamp) from their respective dashboards. In either case:
Partner Institution or Mentor creates/edits the Program
(Workshop/Bootcamp) → Program enters "Pending Admin Approval" and is not
visible to learners in this state → Admin reviews it in the
Program/Workshop Approvals queue (Section 9, Section 15.18) → Admin
Approves (Program is published on the Build The Proof website and
becomes enrollable) or Rejects (returned to the creator with a reason,
editable and resubmittable). No Program is published without an explicit
Admin approval, regardless of whether it was created by a Partner
Institution or a Mentor.

11.4 Signup / Auth flow

(Unchanged from v1.1.)

12. Navigation Flow

(Unchanged from v1.1, with one addition:) - Mentor Dashboard Sidebar:
Overview → Verification Queue (Training Proofs only) → Review History →
My Profile → Settings - Admin Sidebar: Overview → Categories → Programs
→ Workshops → Assignments → Partner Institutions → Mentors →
Verification Oversight (both AI Verification exceptions and Mentor
Verification) → Users → Analytics → Settings

13. Database Design

(13.1--13.7, 13.9, 13.11, 13.14--13.18 unchanged from v1.1. Updates
below.)

13.8 proofs (updated)

13.10 proof_reports (updated)

13.12 reviews (updated)

13.13 verification (updated)

13.19 Entity Relationship Summary (updated)

users (1) ── (1) profiles users (1) ── (0..1) mentors users (1) ──
(0..1) companies users (1) ── (0..1) partner_institutions categories (1)
── (N) programs partner_institutions (1) ── (N) programs \[when
provider_type = partner\] programs (1) ── (N) workshops workshops (1) ──
(N) assignments users (1) ── (N) proofs proofs (N) ── (1) categories,
(0..1) programs, (0..1) assignments proofs (1) ── (N) proof_files proofs
(1) ── (1) verification \[verification_type = ai_only or mentor, per
source_flow\] verification (N) ── (0..1) mentors (assigned) \[only when
verification_type = mentor, or escalated\] proofs (1) ── (0..N) reviews
── (1) mentors \[only for training proofs\] proofs (1) ── (0..N)
proof_reports \[always present --- AI-only outcome, or AI-assisted
mentor input\] reviews (1) ── (0..1) proof_reports \[training proofs:
report scoped to the review\] proofs (1) ── (0..1) certificates
certificates (0..1) ── (1) partner_institutions proofs (1) ── (N)
comments, likes, bookmarks

14. API Requirements

(14.1--14.3, 14.6--14.9 unchanged from v1.1. Updates below.)

14.4 Proof API (updated)

14.5 AI Verification, Mentor & Verification API (updated, split)

15. UI Screens

(15.1--15.8, 15.13--15.21 unchanged from v1.1. Updates below.)

15.9 AI Report View (restored, Showcase-only)

Components: Confidence Score gauge/dial (0--100), Rubric breakdown bar
chart, Strengths list, Weaknesses list, Suggestions list, status banner
(Verified & Published, or Changes Requested), CTA buttons: "Edit &
Resubmit" (if Changes Requested). Shown only to the Showcase Proof's
owner. There is no "Publish Now" button --- publishing is automatic once
the threshold is cleared, and there is no "Request Mentor Review"
option, since Mentor Verification is reserved for Training Proofs (per
the Admin-escalation exception only, which the user cannot trigger
themselves).

15.10 Verification Queue (Mentor) (updated)

Table/list of assigned + unassigned Training proofs matching mentor's
categories, columns: Proof title, Builder name, Program/Provider,
Category, Submitted date, SLA countdown (color-coded), AI report status
indicator (Not generated / Generating / Ready), "Claim" / "Review"
button. Showcase proofs are never listed here except an Admin-escalated
exception, which appears with a distinct "Escalated from AI
Verification" tag.

15.11 Mentor Review Screen

(Unchanged from v1.1 --- Training proofs only.)

15.12 Public Proof Page (updated)

Adds a clear verification-type badge: "AI Verified" (Showcase) or
"Mentor Verified" (Training, shows verifying Mentor's first
name/initial), alongside the existing Program/Provider tag, Delivery
Mode tag, confidence score summary, Author card, Proof Viewer, action
bar, comments, and "More proofs by this builder" carousel.

15.18 Admin Dashboard (updated)

Adds an AI Verification Escalations queue (Showcase proofs flagged per
FR-8A.5/8A.6) alongside the existing Partner Institution management
panel and Pending Program Approvals queue --- the latter now covers
Programs (Workshops/Bootcamps) submitted by both Partner Institutions
and Mentors, each requiring explicit Admin approval before publishing on
the site (Section 11.3).

16. Validation Rules

(Unchanged from v1.1, plus:) - Verification path assignment (new): a
Proof's verification_type is derived automatically and immutably from
source_flow/program_id at creation (showcase/null → ai_only;
training/present → mentor); it cannot be chosen or changed by the user,
and can only be changed by Admin via the escalation-resolution action
(FR-8A.5 exception). - Showcase auto-publish (new): a Showcase Proof can
only reach published automatically when its AI confidence score is at or
above the configured threshold; below it, the system automatically sets
changes_requested --- there is no user-facing action to force either
outcome. - Training publish (unchanged from v1.1): a Training Proof can
only reach published as an automatic consequence of a Mentor "Approved"
decision; there is no AI-only or threshold-based bypass for Training
Proofs.

17. Roles & Permissions

(Unchanged from v1.1, with one clarification:) the "Claim & review
proofs in queue" and "Approve/Reject/Request changes" rows apply to
Training Proofs only for the Mentor role; Mentors have no claim/review
capability over Showcase Proofs except via an Admin-initiated escalation
assignment.

18. Business Rules

(1, 3--9, 11--12 unchanged from v1.1. Updates/additions below.)

(Revised again in v1.2) Verification path is determined by how the Proof
originated: a Proof submitted as part of a Program enrollment (Training,
Flow 2 --- Build The Proof's own training or a Partner Institution)
always requires a Mentor "Approved" decision, with AI-assisted
evaluation as an input to that Mentor. A Proof with no Program
association (Showcase, Flow 1) is evaluated and verified by AI alone,
with no Mentor step, and auto-publishes once its confidence score clears
the configured threshold.

(Revised again in v1.2) AI evaluation is used exclusively within Proof
Verification --- never as a pre-verification gate outside of it --- but
which verification path a given Proof uses (AI-only
vs. Mentor-led-and-AI-assisted) depends on its source_flow, per rule 2.

(New) A Showcase Proof that receives an automatic "Changes Requested"
outcome from AI Verification a configurable number of consecutive times
(default: 3) is escalated to the Admin queue rather than looping
indefinitely; Admin may manually verify, manually reject, or route the
Proof into Mentor Verification as a one-off exception.

(New) Once a Showcase Proof is escalated into Mentor Verification (rule
13), it follows the Training Proof state machine (Section 20B) for the
remainder of its lifecycle, and its resulting badge on publish is
"Mentor Verified," reflecting how it was actually verified.

19A. AI Verification (Showcase Proofs) --- new, standalone from Mentor
Verification

19A.1 Trigger

AI Verification triggers automatically when a Showcase Proof
(source_flow = showcase) transitions from draft → ai_reviewing via the
submit action (FR-6.3).

19A.2 Inputs

Proof metadata (title, description, category, skills tags) and Proof
Files (parsed content), evaluated against the same category-specific
rubric described in Section 19B.2.

19A.3 Evaluation Process

Content extraction and normalization from all Proof Files.

Rubric-dimension scoring and aggregate Confidence Score computed exactly
as in Section 19B.3.

Result persisted to proof_reports (visibility = owner_visible).

The Proof's status transitions automatically based on the score --- this
is the one path where the AI's output directly drives a status change,
since there is no Mentor to gate it:

Score ≥ threshold → verified → published (auto) → Certificate issued,
badged "AI Verified."

Score \< threshold → changes_requested, AI feedback shown to the owner.

19A.4 Confidence Score Bands (Showcase --- status-determining, unlike
the Training bands in 19B.4)

(Default auto-publish threshold: 75, configurable per category by
Admin.)

19A.5 Failure & Escalation Handling

AI service timeout/error → automatic retry (max 3, exponential backoff)
→ persistent failure flags the Proof to the Admin escalation queue
(FR-8A.6).

Repeated "Changes Requested" outcomes (default: 3 consecutive) → flagged
to the Admin escalation queue (FR-8A.5, Section 18 rule 13) rather than
looping indefinitely.

Admin resolution options: manually verify, manually reject, or convert
to Mentor Verification (Section 18 rule 14) --- this is the only
circumstance in which a Showcase Proof is ever seen by a Mentor.

19A.6 Model Governance

model_version recorded per report; Admin escalation resolutions are
logged and can inform future threshold calibration, alongside Mentor
decisions from the Training path (Section 19B.7).

19B. AI-Assisted Verification (Training Proofs, within Mentor
Verification)

(This is the AI Verification approach introduced in v1.1 Section 19,
retained unchanged for Training Proofs, renumbered here as 19B for
clarity against the new 19A.)

19B.1 Trigger

Triggers when a Mentor claims a Training Proof (Pending Verification →
Under Review).

19B.2 Inputs

Proof metadata, parsed Proof Files, and the category-specific rubric
(Marketing / Programming / Finance each have distinct evaluation
dimensions).

19B.3 Evaluation Process

Content extraction and normalization.

Rubric-dimension scoring (0--100 per dimension) and weighted-average
Confidence Score.

Structured Feedback generation (Strengths, Weaknesses, Suggestions).

Result persisted to proof_reports (review_id set, visibility =
mentor_only), surfaced to the claiming Mentor. Proof status does not
change as a result of this step --- only the Mentor's subsequent
decision changes it.

19B.4 Confidence Score Bands (Training --- informational only, never
status-determining)

19B.5 Feedback Delivery

Visible only to the assigned Mentor (and Admin) during review; a
redacted public-safe summary may appear on the Public Proof Page
post-publish.

19B.6 Failure Handling

AI service failure does not block the Mentor's decision; retries
automatically (max 3) in the background; persistent failure is flagged
to Admin for monitoring, not gating.

19B.7 Model Governance

model_version recorded per report; Mentor decisions logged as a future
calibration signal.

20. Verification Workflow

(Split into two independent state machines, replacing v1.1's single
Section 20.)

20A. AI Verification States (Showcase Proofs)

AI Reviewing --- Proof submitted, AI Verification in progress.

Changes Requested --- AI confidence score below threshold; feedback
returned to the user.

Verified --- AI confidence score at/above threshold.

Published --- Verified Showcase Proof made public automatically, badged
"AI Verified."

Rejected --- only reachable via Admin manual resolution after escalation
(Section 18 rule 13); resubmission allowed after cooldown.

(Escalated) Pending Verification / Under Review / etc. --- only
reachable via Admin conversion to Mentor Verification (Section 18 rule
14), at which point the Proof continues under the 20B state machine.

\[AI Reviewing\] ├─ score ≥ threshold ──► \[Verified\] ──► \[Published\]
(AI Verified, Certificate Issued) └─ score \< threshold ──► \[Changes
Requested\] ──(user edits)──► \[AI Reviewing\] │ (N consecutive times) ▼
\[Admin Escalation\] ┌────────────────────┼────────────────────┐ Admin
verifies Admin rejects Admin routes to Mentor Verification │ │ │ ▼ ▼ ▼
\[Published\] \[Rejected\] (continues under 20B, badged (AI Verified)
(cooldown, then "Mentor Verified" on eventual Draft resubmission)
Published outcome)

20B. Mentor Verification States (Training Proofs) --- unchanged from
v1.1 Section 20

Pending Verification --- submitted, awaiting mentor claim.

Under Review --- mentor has claimed; AI-assisted analysis runs here,
mentor-only.

Changes Requested --- mentor asked for revisions.

Approved (Verified) --- mentor approved.

Published --- auto-published on Verified, badged "Mentor Verified."

Rejected --- resubmission allowed after cooldown.

\[Pending Verification\] │ (mentor claims) ▼ \[Under Review\] ──
AI-assisted analysis, mentor-only ── ┌────────┼────────┐ approve
request_changes reject │ │ │ ▼ ▼ ▼ \[Verified\] \[Changes \[Rejected\] │
Requested\] │ ▼ │ (cooldown) \[Published\] │ │ (Mentor ▼ ▼ Verified,
(user edits) ──► \[Pending Verification\] \[Draft\] Certificate
(re-enters queue, AI re-runs at next claim) Issued)

20C. SLA & Escalation

AI Verification (Showcase): target turnaround \< 10 minutes p95 from
submission to outcome (Section 5); no SLA "breach" concept in the human
sense, but persistent failures/loops trigger the Admin escalation path
(Section 19A.5).

Mentor Verification (Training): unchanged from v1.1 --- default 72-hour
SLA from claim; amber at 48 hours, red/Admin-notified at 72 hours;
unclaimed Pending Verification proofs older than 24 hours surfaced to
Admin.

20D. Admin Override

Admin can override any verification outcome --- AI-only (Showcase) or
Mentor (Training) --- with mandatory reason logged; all overrides
recorded in verification.state_history with actor_id = admin user.

21. Notifications

22. Analytics Dashboard

(Unchanged from v1.1, plus:) - AI Verification funnel (Showcase, new):
submissions, auto-published rate, auto-changes-requested rate, average
consecutive-attempts count, escalation rate to Admin. - Mentor
Verification funnel (Training): as in v1.1 --- unchanged. - Published
Proofs by verification type: AI Verified vs. Mentor Verified split,
tracked toward the 1,000 Proof Builder milestone.

23. Acceptance Criteria

(AC-1, AC-3 through AC-12 largely retained from v1.1 with the following
being the key change; renumbered where needed.)

AC-1: Given a user with no existing proof, when they enroll in a Program
(Partner-delivered or Build-The-Proof-delivered) and complete all
Workshops/Assignments and submit a Project, then the Project must enter
Mentor Verification and require a Mentor "Approved" decision before it
can be published.

AC-2 (revised for v1.2): Given a user uploads existing proof with no
Program association (Showcase), when AI Verification returns a
confidence score at or above the configured threshold, then the Proof
must automatically transition to Verified → Published, badged "AI
Verified," with no Mentor ever assigned or involved.

AC-2b (new): Given a Showcase Proof's AI Verification confidence score
is below the configured threshold, then the Proof must automatically
transition to "Changes Requested" with the AI feedback attached, and
must not publish.

AC-2c (new): Given a Showcase Proof has received "Changes Requested"
from AI Verification for the Nth consecutive time (default N=3), then it
must be flagged to the Admin escalation queue and must not continue
looping indefinitely without Admin visibility.

AC-3: Given a Training Proof is "Under Review," when a Mentor submits
"Approved," then the system must mark it Verified (Mentor Verified),
auto-publish it, generate exactly one Certificate, and send
notifications within 5 minutes.

AC-4: Given a Training Proof is "Changes Requested," when the user edits
and resubmits, then it must re-enter "Pending Verification," and a fresh
AI-assisted report must be generated at the next Mentor claim.

AC-5: Given a Mentor attempts to claim a Proof outside their assigned
Category, or attempts to claim a Showcase Proof that has not been
Admin-escalated, then the claim action must be rejected with a clear
error.

AC-6: Given a Training Proof has been "Under Review" for more than 72
hours, then it must appear flagged (red) in both the Mentor's queue and
the Admin dashboard.

AC-7: Given a visitor searches the Proof Directory by a Skill tag,
Category, and Verification-type filter together, then only Published
proofs matching all three are returned.

AC-8: Milestone counter behavior unchanged from v1.1.

AC-9: File-size validation unchanged from v1.1.

AC-10: Certificate revocation behavior unchanged from v1.1.

AC-11: Partner Institution Program approval-gating unchanged from v1.1.

AC-12: Given an AI evaluation service call fails during a Mentor's
review of a Training Proof, then the Mentor must still be able to submit
a decision without the AI report present.

24. Edge Cases

(Unchanged from v1.1, plus:) - A Showcase Proof oscillates between "AI
Reviewing" and "Changes Requested" without ever reaching the threshold →
must be escalated to Admin after the configured consecutive-attempt
limit (default 3), not left to loop indefinitely (Section 18 rule 13). -
A user enrolled in a Program submits work that closely resembles
pre-existing material they also want to showcase independently → the
Program-linked submission always follows Mentor Verification (Training);
if the user separately uploads similar work with no Program tag, that
separate upload follows AI Verification (Showcase) --- the two are
tracked as distinct Proofs. - Admin resolves a Showcase escalation by
routing it into Mentor Verification, then the assigned Mentor rejects it
→ the Proof follows the standard Training rejection/cooldown path
(Section 20B) from that point on, and if ever republished it is badged
"Mentor Verified," not "AI Verified." - A Partner Institution or
Build-The-Proof-run Program somehow produces a submission with
program_id null due to a data error → must be treated as a
data-integrity bug to fix (all Training submissions must carry
program_id), not silently routed into AI Verification.

25. Security Requirements

(Unchanged from v1.1.)

26. Performance Requirements

(Unchanged from v1.1, plus:) - AI Verification (Showcase) turnaround: \<
10 minutes p95 from submission to automatic Published/Changes-Requested
outcome, matching the existing "AI-assisted analysis" performance target
but now applied at submission time rather than at Mentor-claim time for
this path specifically. - AI-assisted analysis (Training, within Mentor
review): \< 10 minutes p95 from claim to report ready, as in v1.1.

27. Future Roadmap

(Unchanged from v1.1, plus:) - Phase 2+: consider allowing configurable,
category-specific escalation limits and auto-publish thresholds to be
self-tuned from observed Mentor-decision data (Section 19A.6/19B.7), so
the AI-only Showcase path's accuracy converges toward Mentor judgment
over time.

28. Technical Architecture

(Unchanged from v1.1, plus:) - The AI Evaluation microservice now
exposes two distinct invocation modes: a synchronous/near-real-time
Showcase mode (triggered at Proof submission, writes directly to Proof
status) and the existing Mentor-assist mode (triggered at Mentor claim,
writes only to proof_reports for that review). Both share the same
underlying rubric-driven evaluation pipeline and model_version tracking.

29. Sprint Planning (Indicative, 2-week sprints, \~12-sprint Phase 1)

30. Development Checklist

(Unchanged from v1.1, plus:) - \[ \] AI Verification pipeline for
Showcase Proofs implemented as a submission-time, no-mentor path with
auto-publish/changes-requested logic and escalation-count tracking. - \[
\] Mentor Verification Queue strictly scoped to Training Proofs;
Showcase Proofs confirmed absent from the queue except via Admin
escalation. - \[ \] verification_type correctly derived, immutable
outside the Admin-escalation exception, and surfaced consistently across
Proof detail, Public Proof Page, certificates, and analytics. - \[ \]
Admin AI Verification Escalations queue implemented with manually-verify
/ manually-reject / route-to-Mentor-Verification actions. - \[ \] All
Acceptance Criteria (Section 23) verified via QA test cases, including
the new AI-Verification-specific ACs.

End of PRD --- Build The Proof, Phase 1 MVP, v1.2.
