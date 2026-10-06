# Build The Proof UI Page Tickets

## How to use these tickets

Tickets are ordered by dependency and then by portal. Each page ticket includes its route, required UI/content, and page-level acceptance criteria. Global acceptance criteria from `ui-build-plan.md` still apply to every page.

Priority labels:

- **P0:** required core journey or governance surface
- **P1:** required supporting surface
- **P2:** shared demonstration/support state

## Epic 0 — Foundations and shared UI

### UI-001 — Initialize the frontend foundation (P0)

**Scope:** Initialize Next.js App Router, TypeScript, Tailwind, base UI primitives, Lucide icons, global font/color/radius tokens, formatting, lint, type-check, and build scripts.

**Acceptance criteria:** The app runs locally; strict TypeScript is enabled; global styles load; a production build succeeds before feature pages begin; no backend/API/database/auth/payment/AI packages are configured for runtime behavior.

### UI-002 — Domain types, status configuration, and mock selectors (P0)

**Scope:** Implement the types and centralized fixtures in `mock-data-plan.md`, plus pure join/filter/aggregation helpers.

**Acceptance criteria:** All entity relationships resolve; every required status/badge has a single label/color/icon mapping; public selectors return only Published proofs; mentor queue selectors enforce Training-only plus Admin-escalated exception rules.

### UI-003 — Public shell (P0)

**Scope:** `PublicHeader`, mobile menu, `PublicFooter`, skip link, shared container/section patterns, active navigation.

**Acceptance criteria:** All public routes are reachable from header/footer or contextual links; keyboard and mobile navigation work; header CTAs route to mock login or proof upload; the shell has no dead core links.

### UI-004 — Dashboard shells and role switcher (P0)

**Scope:** Typed navigation, `DashboardShell`, responsive sidebar/drawer, topbar, breadcrumbs, portal identity, profile menu, notifications button, role switcher, five portal accent themes.

**Acceptance criteria:** Every portal has distinct active navigation and accent identity; desktop/mobile shells work; role switching reaches the chosen dashboard; current-route and focus states are visible.

### UI-005 — Shared content patterns (P0)

**Scope:** Page headers, cards, metrics, badges, filters, tables/card lists, progress, timeline, file cards, dialog/toast mocks, empty/loading/error components.

**Acceptance criteria:** Components are typed, composable, and keyboard accessible; color is not the sole status signal; tables remain usable on narrow screens; selected pages can demonstrate empty/loading/error variants without changing the default populated state.

## Epic 1 — Public website

### PUB-001 — Home (P0)

**Route:** `/`

**Build:** Hero with “Showcase Existing Work” and “Start Training”; proof-over-resume problem section; two-flow explanation; trust/badge explanation; milestone counter toward 1,000 Proof Builders; three category cards; featured proofs/programs; CTA bands for users, mentors, partners, and companies.

**Acceptance criteria:** Both hero CTAs lead into the correct mock journey; AI Verified and Mentor Verified are described accurately; featured cards link to seeded detail routes; every requested home section contains realistic copy; hero and grids stack cleanly on mobile.

### PUB-002 — How It Works (P0)

**Route:** `/how-it-works`

**Build:** Side-by-side/stacked Showcase and Training flow timelines, badge comparison, certificate explanation, verification guardrails, FAQs, next-step CTAs.

**Acceptance criteria:** Showcase is shown as no-program/AI-only and Training as program-linked/mentor-approved; no UI suggests users can choose their badge or force publish; flow diagrams remain readable on mobile; CTAs link to upload and programs.

### PUB-003 — Categories Index (P0)

**Route:** `/categories`

**Build:** Intro, Marketing/Programming/Finance cards, derived program/proof counts, top skills, category comparison, CTA.

**Acceptance criteria:** Exactly the three MVP categories appear; each card links to its dynamic detail page; counts and skills come from centralized mock data; category cards adapt from one to three columns.

### PUB-004 — Category Detail (P0)

**Route:** `/categories/[slug]`

**Build:** Category hero, overview metrics, top skills, relevant program grid, Published proof grid, mentor/provider highlights, empty subsection handling.

**Acceptance criteria:** All three seeded slugs resolve; programs/proofs match the category; links carry category context where useful; unknown slugs show 404; no unpublished proof is shown.

### PUB-005 — Programs Listing (P0)

**Route:** `/programs`

**Build:** Search, category/provider/delivery/price filters, active chips, sorting, results summary, program card grid, pagination mock, no-results state.

**Acceptance criteria:** Combined filters update visible mock results and URL parameters; each card shows provider type/name, delivery mode, price, duration, status/availability, and enroll CTA; only public/enrollable programs appear by default; filters move into a mobile sheet.

### PUB-006 — Program Detail (P0)

**Route:** `/programs/[slug]`

**Build:** Program hero, provider and mode/location, price and enrollment panel, outcomes/skills, workshop sequence, assignments, mentor/provider cards, final proof outcome, Mentor Verified certificate explanation, FAQs.

**Acceptance criteria:** Workshop and assignment hierarchy comes from related fixtures; provider/mode/location are coherent; final work is explicitly Training/Mentor Verified; enroll is clearly a mock action and never charges; unknown slugs show 404.

### PUB-007 — Proof Directory (P0)

**Route:** `/proofs`

**Build:** Search, Category/Program/Provider/Delivery/Skill/Verification Type/Date filters, active chips, sort, proof grid, pagination/no-results states.

**Acceptance criteria:** Only Published proofs render; combined Category + Skill + Verification Type filters return the correct intersection; filter state is reflected in the URL; cards distinguish AI Verified from Mentor Verified; filter UI is mobile accessible.

### PUB-008 — Public Proof Page (P0)

**Route:** `/proofs/[slug]`

**Build:** Title/description, author, skills, badge, program/provider/mode when Training, confidence/public-safe summary, proof viewer and file list, certificate link, share bar, mock likes/comments/bookmarks, related builder proofs.

**Acceptance criteria:** Showcase pages do not invent program/mentor context; Training pages show mentor/provider attribution; raw Training AI report is never exposed; interactions give local feedback; certificate/author/related links resolve; unknown or unpublished slugs show 404.

### PUB-009 — Proof Builder Profile (P0)

**Route:** `/builders/[username]`

**Build:** Profile header, bio, categories/skills, social links, verified proof grid, verification split/counts, certificate cards, availability/contact cue.

**Acceptance criteria:** Only public Published proofs and public certificates appear; badge labels remain proof-specific; social links have accessible names; seeded usernames resolve and unknown names show 404; profile collapses cleanly on mobile.

### PUB-010 — Certificate Verify (P0)

**Route:** `/certificates/verify/[certificateId]`

**Build:** Verified lookup treatment, Valid/Revoked banner, holder, proof, verification type, provider/mentor when relevant, issue date, public verification ID, related links, fraud-report/contact cue.

**Acceptance criteria:** Valid and Revoked fixtures render distinct unambiguous states; revoked certificates retain holder/proof context and reason/date; IDs and links come from fixtures; unknown IDs show a not-found verification result without implying validity.

### PUB-011 — Mentor Landing Page (P1)

**Route:** `/mentors`

**Build:** Mentor value proposition, Training-only review workflow, AI-assist explanation, SLA/capacity tools, program creation, revenue-share concept, mentor testimonials/profiles, CTA.

**Acceptance criteria:** Copy never suggests ordinary Showcase proofs enter mentor queues; earnings percentages are not presented as finalized policy; CTA reaches mock login/mentor portal; sections are polished and responsive.

### PUB-012 — Partner Landing Page (P1)

**Route:** `/partners`

**Build:** Institution value proposition, program/cohort tools, online/offline delivery, Admin approval process, learner outcomes, negotiated revenue split, partner examples, CTA.

**Acceptance criteria:** Explicit Admin approval before publish is described; split is institution-specific; CTA reaches partner login/contact; named mock partners link or display consistently.

### PUB-013 — Company Landing Page (P1)

**Route:** `/companies`

**Build:** Proof-first hiring pitch, search/filter illustration, verification comparison, candidate/proof preview cards, workflow, CTA.

**Acceptance criteria:** The page emphasizes verified work rather than resumes; sample profiles link to public builders/proofs; CTA reaches company portal/login; verification claims match the PRD.

### PUB-014 — Contact (P1)

**Route:** `/contact`

**Build:** Audience-aware contact form, subject/message fields, alternate contact/support cards, response expectation, privacy note, mock success state.

**Acceptance criteria:** Inputs are labeled and validate required fields locally; submit makes no network request and displays an explicit demo confirmation; keyboard/focus behavior is correct; content is product-specific.

### PUB-015 — Mock Login and Role Entry (P1)

**Route:** `/login`

**Build:** Demo account card, role selection, mock email/password fields, quick-entry buttons for five portals, public return link, UI-only disclaimer.

**Acceptance criteria:** Each role enters the correct dashboard; no credentials are transmitted/stored; form is accessible; page clearly states authentication is mocked.

## Epic 2 — Proof Builder portal

### USR-001 — User Dashboard (P0)

**Route:** `/user/dashboard`

**Build:** Welcome/header actions, proof/program/certificate metrics, proof status summary, active enrollment progress, recent notifications, recent certificates, next steps, quick actions.

**Acceptance criteria:** Data represents the same current user across sections; Showcase and Training labels are visible; all cards/actions link to valid portal routes; metrics stack and lists remain usable on mobile.

### USR-002 — My Proofs (P0)

**Route:** `/user/proofs`

**Build:** Search, source-flow/status/verification filters, table-to-card responsive list, all requested proof states, upload CTA, per-row contextual actions, empty state.

**Acceptance criteria:** Draft, Pending Verification, Changes Requested, and Published examples appear, with AI Reviewing/Under Review where applicable; source flow controls which status/badge text is shown; owner detail/edit/verification links resolve; mobile cards preserve all critical actions.

### USR-003 — Upload Existing Proof (P0)

**Route:** `/user/proofs/new`

**Build:** `ProofUploadMockForm` with title, 50-character description guidance, category, skills, mock files/links, optional cover, upload limits/types, Save Draft and Submit actions, verification-path explainer.

**Acceptance criteria:** There is no Program selector; at least one file/link and skill are required for mock submission; file types/25MB per-file/100MB total limits are stated; submit explains AI Reviewing and never calls an API; validation and keyboard behavior are accessible.

### USR-004 — Private Proof Detail (P0)

**Route:** `/user/proofs/[id]`

**Build:** Owner summary, source-flow/status/badge context, status timeline, metadata, files, feedback/comments, program context for Training, action panel, public preview link when Published.

**Acceptance criteria:** Actions match status (edit Draft/Changes Requested, view verification, preview Published); Training proof context includes program without exposing mentor-only raw AI content; unknown/non-owned fixtures use a safe not-found state; layout becomes single-column on mobile.

### USR-005 — Proof Edit (P0)

**Route:** `/user/proofs/[id]/edit`

**Build:** Prefilled metadata/file form, current reviewer/AI feedback summary, change checklist, Save and Resubmit actions, unsaved-change dialog mock.

**Acceptance criteria:** Only editable-status fixtures expose editing; Showcase resubmit returns to AI Reviewing language while Training resubmit returns to Pending Verification language; Program association cannot be edited; mock actions validate and provide feedback.

### USR-006 — Verification Status / Showcase AI Report (P0)

**Route:** `/user/proofs/[id]/verification`

**Build:** Current status, path-specific timeline, reviewer outcome/comments, retry/attempt context, changes section; owner-visible confidence gauge, rubric, strengths/weaknesses/suggestions only for Showcase; certificate result when Published.

**Acceptance criteria:** Raw report is shown only for an owned Showcase proof; Training owner sees mentor feedback but not mentor-only AI report; no “Publish Now” or user-triggered “Request Mentor Review” exists; Changes Requested exposes Edit & Resubmit; Published links to public proof/certificate.

### USR-007 — My Programs (P0)

**Route:** `/user/programs`

**Build:** Active/completed enrollment tabs, progress cards, provider/mode, next workshop, assignment/final project status, browse-program CTA, empty state.

**Acceptance criteria:** Progress and next-step data derives from enrollments/workshops; active cards link to the correct enrollment; completion requires verified final proof in the displayed model; mobile layout remains scannable.

### USR-008 — Program Learning Page (P0)

**Route:** `/user/programs/[enrollmentId]`

**Build:** Program/enrollment header, overall progress, workshop list, assignment cards, resources, next session, final project callout, mentor/provider info.

**Acceptance criteria:** Completion/lock states match mock enrollment data; workshop and assignment routes resolve; final project explains Mentor Verification; unknown or wrong-user enrollments show a safe not-found state.

### USR-009 — Workshop Detail (P1)

**Route:** `/user/programs/[enrollmentId]/workshops/[workshopId]`

**Build:** Lesson content, objectives, live/recording/venue info, resources, completion control mock, assignments, previous/next navigation.

**Acceptance criteria:** Workshop belongs to the routed enrollment's program; delivery details match mode; assignment CTA resolves; mock completion updates local UI only; content and resources are meaningful rather than placeholders.

### USR-010 — Assignment Submit (P0)

**Route:** `/user/assignments/[assignmentId]/submit`

**Build:** Instructions, deliverables, due/status info, rubric/requirements, mock file/link upload, learner note, save/submit actions, confirmation.

**Acceptance criteria:** Required deliverables and limits are visible; mock submission does not upload; final-project assignment identifies the resulting Training proof path; validation/focus/errors are accessible; route handles unknown assignments.

### USR-011 — Certificates (P1)

**Route:** `/user/certificates`

**Build:** Valid/revoked grouping or filter, certificate cards, proof/program/verification attribution, issue date/public ID, mock download/share, verify link, empty state.

**Acceptance criteria:** AI and Mentor certificates are visually distinct; verify links resolve; revoked state cannot look valid; download/share gives mock feedback; cards are responsive.

### USR-012 — Notifications (P1)

**Route:** `/user/notifications`

**Build:** All/unread/type filters, notification list, dates, channel indicators, Mark Read/Mark All Read mocks, related links, empty state.

**Acceptance criteria:** Read state changes locally; filters work; notification links resolve to proof/program/certificate routes; unread styling is not color-only; no real message is sent.

### USR-013 — Settings (P1)

**Route:** `/user/settings`

**Build:** Profile, account, social links, notification-channel preferences, privacy/public profile preferences, mock save states.

**Acceptance criteria:** Fields are prefilled from current-user data; all controls are labeled; save is local-only and confirmed; destructive/account actions are clearly disabled or mock-confirmed; mobile forms remain usable.

## Epic 3 — Mentor portal

### MTR-001 — Mentor Dashboard (P0)

**Route:** `/mentor/dashboard`

**Build:** Pending/claimed/overdue metrics, SLA alerts, approval rate and average review time, urgent queue preview, earnings summary, program statuses, quick actions.

**Acceptance criteria:** Queue preview contains Training proofs plus any tagged Admin exception only; overdue state is red and text-labeled; earnings are described as mock revenue share; links reach queue/review/program/earnings routes.

### MTR-002 — Verification Queue (P0)

**Route:** `/mentor/queue`

**Build:** Assigned/unassigned tabs, search/category/program/SLA/report filters, queue table/cards with title, builder, provider, category, submitted date, SLA countdown, AI report status, Claim/Review.

**Acceptance criteria:** Regular Showcase proofs never appear; Admin-escalated Showcase fixture is distinctly tagged; category mismatch cannot be claimed in the mock UI; 48h amber/72h red/unclaimed 24h+ states are represented; responsive record cards preserve actions.

### MTR-003 — Mentor Review Workspace (P0)

**Route:** `/mentor/reviews/[proofId]`

**Build:** Proof viewer/file list, builder and program/provider context, AI-assisted report/status, rubric, inline comment mock, notes, decision box with Approve/Request Changes/Reject, SLA indicator, history.

**Acceptance criteria:** The standard route opens Training proofs or an explicitly escalated Showcase proof; AI report is mentor-only context and is never labeled decisive; all three decisions require appropriate confirmation/reasons; decision controls remain enabled for a Failed report fixture; mobile uses usable tabs/sections.

### MTR-004 — Review History (P1)

**Route:** `/mentor/history`

**Build:** Search/filter table, proof/builder/program, decision, review duration, date, certificate/public proof link where approved, detail expansion.

**Acceptance criteria:** Approved, Changes Requested, and Rejected examples appear; dates/durations are coherent; filters work; links resolve; empty state is available.

### MTR-005 — My Programs (P0)

**Route:** `/mentor/programs`

**Build:** Program status tabs/cards/table, enrollment/completion stats for published programs, rejection reason, create/edit actions.

**Acceptance criteria:** Draft, Pending Approval, Approved/Published, and Rejected states are demonstrated; non-approved programs are not described as publicly enrollable; edit/create routes resolve; rejected items show actionable Admin feedback.

### MTR-006 — Create Program (P0)

**Route:** `/mentor/programs/new`

**Build:** Program builder with overview, category, mode/location, price, outcomes, workshops, assignments, final project, save draft and submit approval actions.

**Acceptance criteria:** At least one workshop/final outcome is required for mock submit; nested editors are keyboard usable; submission clearly produces Pending Approval, not Published; no payment/backend call occurs.

### MTR-007 — Edit Program (P0)

**Route:** `/mentor/programs/[id]/edit`

**Build:** Prefilled shared program builder, current status/Admin feedback, change summary, save/resubmit controls.

**Acceptance criteria:** Routed program belongs to the mentor fixture; rejection feedback remains visible; material edit/resubmit language returns to Pending Approval; unknown IDs show safe not-found.

### MTR-008 — Earnings (P1)

**Route:** `/mentor/earnings`

**Build:** Accrued/pending/paid metrics, monthly mock chart, revenue-share explanation, transaction table with program/proof context, payout statuses.

**Acceptance criteria:** All values are marked illustrative; no universal finalized percentage is asserted; filters/totals are coherent; Paid/Pending/Payout Pending/Paid Out states appear; payout control is mock-only.

### MTR-009 — Mentor Profile (P1)

**Route:** `/mentor/profile`

**Build:** Public preview plus edit controls for bio, categories, skills, experience, availability/capacity, links, profile completion.

**Acceptance criteria:** Data matches mentor fixtures; category choice informs queue explanation; save is local-only; public/private fields are clearly distinguished; controls are accessible.

## Epic 4 — Partner Institution portal

### PTR-001 — Partner Dashboard (P0)

**Route:** `/partner/dashboard`

**Build:** Active programs, learners, completion rate, gross/partner revenue, pending approvals, cohort progress, recent activity, quick actions.

**Acceptance criteria:** Metrics reconcile with partner fixtures; negotiated split context is visible; pending approval and learner alerts link to correct pages; dashboard works on mobile.

### PTR-002 — My Programs (P0)

**Route:** `/partner/programs`

**Build:** Status tabs/table/cards with mode, enrollment, revenue, completion, rejection reason, create/edit actions.

**Acceptance criteria:** All important program statuses render; Pending/Rejected programs are not publicly enrollable; values derive from partner-specific programs/earnings; responsive cards preserve edit/status context.

### PTR-003 — Create Program (P0)

**Route:** `/partner/programs/new`

**Build:** Shared program builder plus institution provider, delivery venue, pricing, cohort, workshop/assignment/final proof sections.

**Acceptance criteria:** Online/offline details validate appropriately; final output is a Training/Mentor Verified proof; mock submission enters Pending Approval; no real payment or approval action occurs.

### PTR-004 — Edit Program (P0)

**Route:** `/partner/programs/[id]/edit`

**Build:** Prefilled partner program builder, status/rejection banner, cohort-impact note, save/resubmit controls.

**Acceptance criteria:** Program belongs to current partner; rejection reason is visible when present; resubmission returns to Pending Approval language; unknown IDs show not-found.

### PTR-005 — Approval Status (P0)

**Route:** `/partner/approvals`

**Build:** Pending/Approved/Rejected tabs, submission/update timestamps, Admin note/reason, approval timeline, edit/resubmit action.

**Acceptance criteria:** Each state is unambiguous; rejected record includes meaningful reason; pending record explains it is hidden from learners; links resolve to edit pages; filters work.

### PTR-006 — Learner Roster (P0)

**Route:** `/partner/learners`

**Build:** Program/cohort/status search filters, learner table/cards, progress, assignment status, final proof status, certificate status, summary metrics.

**Acceptance criteria:** Roster only includes partner learners; program/progress/proof/certificate states are coherent; overdue/at-risk indicators use text plus color; responsive view preserves learner identity and next action.

### PTR-007 — Earnings (P1)

**Route:** `/partner/earnings`

**Build:** Gross revenue, negotiated partner share, platform share, pending payout, monthly chart, program breakdown, transaction/payout history.

**Acceptance criteria:** Partner-specific negotiated percentage drives displayed splits; Gross = Partner + Platform for applicable non-refund rows; status badges cover required revenue states; actions are mock-only.

### PTR-008 — Institution Profile (P1)

**Route:** `/partner/profile`

**Build:** Logo, name, description, website, location, categories, delivery capabilities, public preview, mock edit/save.

**Acceptance criteria:** Required fields are labeled and prefilled; image upload is a mock preview; website/location are accessible; save is local-only; public preview matches fixture data.

## Epic 5 — Company portal

### CMP-001 — Company Dashboard (P0)

**Route:** `/company/dashboard`

**Build:** Saved candidate/proof metrics, recent views, recommended Proof Builders, recent saved proofs, search CTA, hiring-interest summary.

**Acceptance criteria:** Recommendations align with the company's mock hiring skills/categories; profile/proof links resolve; saved counts match fixtures; layout is responsive.

### CMP-002 — Candidate Search (P0)

**Route:** `/company/search`

**Build:** Search and Category/Skill/Verification Type/availability filters, active chips, sorting, candidate cards, verified proof highlights, save action, no-results state.

**Acceptance criteria:** Combined filters return matching builders/proofs; verification filter evaluates published evidence rather than a self-declared profile label; URL reflects filters; cards link to public profiles/proofs; save is local-only.

### CMP-003 — Saved Candidates (P1)

**Route:** `/company/saved-candidates`

**Build:** Table/cards with candidate, top proof, skills, saved date, editable mock notes/tags, remove action, search/filter.

**Acceptance criteria:** All candidates resolve to public profiles; notes/tags update locally with feedback; remove requires confirmation or undo; mobile cards retain notes and primary evidence.

### CMP-004 — Saved Proofs (P1)

**Route:** `/company/saved-proofs`

**Build:** Bookmarked proof grid, filters, company note, author/badge/category, remove action, related candidate links.

**Acceptance criteria:** Only public Published proofs appear; both AI and Mentor verified examples exist; proof/author links resolve; removal is local-only and reversible/confirmed.

### CMP-005 — Company Profile (P1)

**Route:** `/company/profile`

**Build:** Company name/logo/about/site/location/size plus hiring categories, skills, role interests, work-mode preferences, mock save.

**Acceptance criteria:** Controls are labeled and prefilled; interests influence a visible recommendation explanation; upload/save are mock-only; form is responsive and keyboard accessible.

## Epic 6 — Super Admin portal

### ADM-001 — Super Admin Dashboard (P0)

**Route:** `/super-admin/dashboard`

**Build:** North Star progress to 1,000 Verified Proof Builders; users, Published proofs, pending/overdue reviews, revenue, program approvals; verification split/funnel; AI escalation preview; activity/alerts.

**Acceptance criteria:** North Star definition is users with at least one Published proof; AI vs Mentor metrics are distinct; overdue/pending approvals/escalations link to operational pages; mock totals are consistent and responsive.

### ADM-002 — User Management (P0)

**Route:** `/super-admin/users`

**Build:** Search/filter table/cards with user, roles, categories, proof count, joined date, status, last active, mock view/suspend/reactivate actions.

**Acceptance criteria:** Multiple roles/statuses are represented; destructive actions require confirmation/reason; filters work; no action changes real auth; mobile access to actions remains clear.

### ADM-003 — Category Management (P1)

**Route:** `/super-admin/categories`

**Build:** Category metric cards/table, skills list, proof/program counts, threshold summary, mock add/edit/archive drawers.

**Acceptance criteria:** Marketing/Programming/Finance and their skills appear; counts derive from fixtures; AI threshold is described per category; edit actions are local-only and accessible.

### ADM-004 — Program Management (P0)

**Route:** `/super-admin/programs`

**Build:** Search/filter table with provider/type, category, mode, status, price/revenue, enrollments, completion, actions and approval context.

**Acceptance criteria:** All provider types and program statuses appear; combined filters work; pending items route to approvals; public availability matches status; mock moderation actions require feedback.

### ADM-005 — Program Approval Queue (P0)

**Route:** `/super-admin/program-approvals`

**Build:** Mentor/Partner pending submissions, curriculum/provider/mode/price summary, submitted/updated dates, detail drawer, Approve and Reject dialog with reason.

**Acceptance criteria:** Both Mentor and Partner submissions appear; approval mock changes local state toward Published availability; rejection requires a meaningful reason; no program is presented as public before approval.

### ADM-006 — Mentor Management (P0)

**Route:** `/super-admin/mentors`

**Build:** Search/filter table with categories, capacity, active reviews, review count, approval rate, SLA performance, programs, status, mock actions.

**Acceptance criteria:** Active/inactive and capacity variations appear; SLA/capacity values are text-labeled; category matching is visible; actions are local-only and confirmed where disruptive.

### ADM-007 — Partner Management (P0)

**Route:** `/super-admin/partners`

**Build:** Institutions table/cards with status, categories, negotiated split, programs, learners, completion, revenue, detail/action drawer.

**Acceptance criteria:** Splits vary per institution; Active/Pending/Suspended examples appear; metrics link logically to programs; changing status is mock-only and confirmed.

### ADM-008 — Proof Management (P0)

**Route:** `/super-admin/proofs`

**Build:** Search/filter table for all proof statuses, source flows, verification types, categories, owners, flags, dates; public/owner context; moderation action dialog.

**Acceptance criteria:** Showcase and Training origins are explicit; status/verification combinations respect invariants; public link appears only when appropriate; override/moderation mocks require a reason and do not persist.

### ADM-009 — Verification Oversight (P0)

**Route:** `/super-admin/verification`

**Build:** Tabs for AI Escalations, Pending, Under Review, Changes Requested, Rejected, Overdue; summary metrics; filters; AI escalation reasons/attempts/errors; manual verify/reject/rerun/route-to-mentor mocks; mentor assignment mock.

**Acceptance criteria:** AI-only Showcase escalation and Training mentor queues remain visibly separate; three-attempt and persistent-failure examples exist; route-to-mentor changes resulting badge explanation to Mentor Verified; unclaimed 24h+, 48h amber, and 72h red states render; all overrides require a logged-reason mock.

### ADM-010 — Certificate Management (P0)

**Route:** `/super-admin/certificates`

**Build:** Search/filter table with public ID, holder, proof, verification type, issuer/provider, issued date, Valid/Revoked status, verify link, revoke dialog.

**Acceptance criteria:** Valid and Revoked records appear; related links resolve; revoke requires reason and confirmation and updates local display; one certificate per related mock proof is maintained by fixtures.

### ADM-011 — Analytics (P0)

**Route:** `/super-admin/analytics`

**Build:** Date/category filters; Verified Proof Builders trend/goal; Published proofs split; Showcase AI funnel; Training mentor funnel; completion; SLA; revenue; public views; chart text summaries.

**Acceptance criteria:** Required KPIs from PRD/request are present; AI and Mentor verification funnels are not merged; filters update deterministic mock summaries; charts are responsive and have accessible text equivalents; no live analytics call occurs.

### ADM-012 — Settings (P1)

**Route:** `/super-admin/settings`

**Build:** File type/25MB/100MB settings, per-category AI threshold/default 75, three-attempt escalation setting, mentor SLA thresholds, notifications, certificate/feature flags, mock save/reset/audit cue.

**Acceptance criteria:** Values match PRD defaults; settings are explicitly mock and do not alter real services; risky changes require confirmation; controls are labeled with units/help text; save/reset feedback is accessible.

## Epic 7 — Final QA and handoff

### QA-001 — Navigation and route audit (P0)

**Acceptance criteria:** All 62 page routes and five portal redirects in `ui-route-map.md` resolve; every required page is linked from navigation or a contextual parent; no primary card/action uses a dead `#` link; dynamic 404 behavior is verified.

### QA-002 — Responsive and accessibility audit (P0)

**Acceptance criteria:** Representative routes from every portal pass manual checks at 375/768/1024/1440 widths; keyboard flow, headings, labels, focus states, dialogs, menus, and table alternatives are checked; status is never color-only.

### QA-003 — Data and workflow audit (P0)

**Acceptance criteria:** Central fixture validation passes; public data is Published-only; Training proof AI reports are not exposed to owners/public; mentor queue constraint and escalation exception work; program approval gating and certificate revoked state are consistent.

### QA-004 — Build quality gate (P0)

**Acceptance criteria:** Formatting, lint, strict TypeScript, and production build pass; no real API/database/auth/payment/AI integrations or network calls exist; no required page is blank; no important content uses lorem ipsum.
