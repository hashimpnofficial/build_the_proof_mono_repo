# Build The Proof Mock Data Plan

## 1. Goals

The mock layer must make all six app areas feel internally consistent while remaining frontend-only. It will provide:

- Central, typed entities rather than page-local fixture duplication
- Stable IDs/slugs so every card and table can navigate to a working detail route
- Enough status and edge-case coverage to demonstrate both verification flows
- Pure selectors for joins, filtering, sorting, aggregation, and dashboard metrics
- Read-only canonical fixtures plus optional component-local state for mock actions

No mock module will call an API, initialize a database client, contain secrets, or pretend that a payment/AI/file operation is real.

## 2. Planned files

```text
types/index.ts
lib/mock-data/
  users.ts
  proofs.ts
  programs.ts
  workshops.ts
  assignments.ts
  certificates.ts
  mentors.ts
  partners.ts
  companies.ts
  notifications.ts
  analytics.ts
  earnings.ts
  categories.ts
  reviews.ts
  enrollments.ts
  files.ts
lib/mock-selectors.ts
lib/status-config.ts
```

The twelve files explicitly requested are retained. The five additional entity files avoid embedding categories, reviews, enrollments, and file metadata inside unrelated modules.

## 3. Shared TypeScript types

### Identifiers and shared enums

```ts
type ID = string;
type CategorySlug = "marketing" | "programming" | "finance";
type UserRole = "user" | "mentor" | "partner" | "company" | "admin";
type SourceFlow = "showcase" | "training";
type VerificationType = "ai_only" | "mentor" | "platform" | "pending";
type VerificationBadge =
  | "AI Verified"
  | "Mentor Verified"
  | "Platform Verified"
  | "Pending Verification";
type ProofStatus =
  | "Draft"
  | "AI Reviewing"
  | "Pending Verification"
  | "Under Review"
  | "Changes Requested"
  | "Verified"
  | "Published"
  | "Rejected";
type ProgramStatus =
  | "Draft"
  | "Pending Approval"
  | "Approved"
  | "Published"
  | "Rejected"
  | "Archived";
type RevenueStatus = "Paid" | "Pending" | "Refunded" | "Payout Pending" | "Paid Out";
type DeliveryMode = "Online" | "Offline" | "Hybrid";
type ProviderType = "Build The Proof" | "Partner Institution" | "Mentor";
```

### Principal entity shapes

| Type | Important fields |
|---|---|
| `User` | `id`, `username`, `name`, `role`, `headline`, `bio`, `location`, `avatar`, `categorySlugs`, `skillIds`, `socialLinks`, `joinedAt`, `status` |
| `Category` | `id`, `slug`, `name`, `description`, `icon`, `accent`, `skillIds`, `proofCount`, `programCount` |
| `Skill` | `id`, `name`, `categorySlug` |
| `Proof` | `id`, `slug`, `ownerId`, `title`, `summary`, `description`, `categorySlug`, `skillIds`, `sourceFlow`, `programId?`, `assignmentId?`, `status`, `verificationType`, `badge`, `fileIds`, `submittedAt?`, `publishedAt?`, `confidenceSummary?`, `attemptCount`, `isAdminEscalated`, engagement counts |
| `ProofReport` | `id`, `proofId`, `reviewId?`, `visibility`, `status`, `score`, `threshold?`, `modelVersion`, `rubricScores`, `strengths`, `weaknesses`, `suggestions`, `createdAt` |
| `Program` | `id`, `slug`, `title`, `categorySlug`, `providerType`, `providerId?`, `mentorIds`, `deliveryMode`, `location?`, `price`, `currency`, `duration`, `level`, `status`, `workshopIds`, `enrollmentCount`, `completionRate`, `outcomes`, `rejectionReason?` |
| `Workshop` | `id`, `programId`, `order`, `title`, `summary`, `content`, `duration`, `format`, `resourceIds`, `assignmentIds`, `scheduledAt?`, `venue?`, `recordingState?` |
| `Assignment` | `id`, `workshopId`, `title`, `instructions`, `deliverables`, `dueAt`, `submissionStatus`, `allowedFileTypes`, `maxFileSizeMb`, `isFinalProject` |
| `Enrollment` | `id`, `userId`, `programId`, `status`, `progress`, `completedWorkshopIds`, `nextWorkshopId?`, `finalProofId?`, `enrolledAt` |
| `Mentor` | `id`, `userId`, `categorySlugs`, `skillIds`, `capacity`, `availability`, `rating`, `reviewCount`, `approvalRate`, `averageReviewHours`, `programIds`, `status` |
| `Review` | `id`, `proofId`, `mentorId`, `status`, `decision?`, `claimedAt`, `decidedAt?`, `slaDueAt`, `aiReportStatus`, `notes`, `inlineComments`, `isEscalatedShowcase` |
| `Partner` | `id`, `name`, `slug`, `logo`, `description`, `website`, `location`, `categorySlugs`, `programIds`, `negotiatedSharePercent`, `learnerCount`, `status` |
| `Company` | `id`, `name`, `slug`, `logo`, `description`, `website`, `location`, `size`, `hiringCategories`, `hiringSkillIds`, `savedCandidateIds`, `savedProofIds` |
| `Certificate` | `id`, `publicId`, `holderId`, `proofId`, `programId?`, `providerId?`, `mentorId?`, `verificationType`, `status`, `issuedAt`, `revokedAt?`, `revocationReason?` |
| `Notification` | `id`, `recipientId`, `type`, `title`, `body`, `createdAt`, `read`, `href`, `channelStates` |
| `EarningTransaction` | `id`, `recipientType`, `recipientId`, `programId`, `grossAmount`, `sharePercent`, `shareAmount`, `platformAmount`, `currency`, `status`, `occurredAt`, `payoutReference?` |
| `AnalyticsSeries` | named KPI values and dated/category-segmented chart points |

## 4. Seed data inventory

### `categories.ts`

Seed exactly the three MVP categories:

| Category | Example skills | Target fixture counts |
|---|---|---|
| Marketing | Campaign Strategy, SEO, Content Marketing, Analytics, Paid Media, Copywriting | 4 programs, 7+ proofs |
| Programming | TypeScript, React, Next.js, APIs, Testing, Data Structures | 4 programs, 7+ proofs |
| Finance | Financial Modeling, Valuation, Excel, Risk Analysis, Forecasting, Accounting | 4 programs, 6+ proofs |

Counts shown on cards are derived from the mock records rather than separately trusted when feasible.

### `users.ts`

Create 10–12 Proof Builders representing students, graduates, career switchers, and professionals. Suggested named fixtures include:

- Aisha Khan — Growth marketer with both Showcase and Training proofs
- Arjun Mehta — Frontend developer and active learner
- Nisha Iyer — Finance graduate with a Mentor Verified model
- Rohan Das — Career-switching programmer with Changes Requested proof
- Meera Nair — Marketing student with an active cohort
- Kabir Shah — Published full-stack builder

Include one mock signed-in user (`currentUserId`) with:

- One Draft Showcase proof
- One Changes Requested Showcase proof with owner-visible report
- One Published AI Verified Showcase proof
- One active Training enrollment
- One Published Mentor Verified Training proof
- Two certificates and mixed notifications

### `proofs.ts`

Create at least 20 proofs covering:

| Scenario | Required examples |
|---|---:|
| Showcase Draft | 2 |
| Showcase AI Reviewing | 1 |
| Showcase Changes Requested below threshold | 2 |
| Showcase Published / AI Verified | 5 |
| Showcase escalated after 3 attempts | 1 |
| Training Pending Verification | 2 |
| Training Under Review | 2, including one overdue |
| Training Changes Requested | 1 |
| Training Published / Mentor Verified | 5 |
| Rejected | 1 Showcase Admin resolution and 1 Training review if record count permits |

Product-specific sample titles:

- “D2C Launch Campaign: 38% Lower CAC”
- “Accessible Expense Tracker in Next.js”
- “Three-Statement Model for a Renewable Energy Startup”
- “SEO Content Cluster for a Local Health Brand”
- “Inventory Forecasting Dashboard”
- “Offline Cohort Capstone: Retail Credit Risk Memo”

Consistency invariants:

1. `sourceFlow === "showcase"` normally implies no `programId` and `verificationType === "ai_only"`.
2. `sourceFlow === "training"` always has a `programId` and `verificationType === "mentor"`.
3. An escalated Showcase proof may switch to `verificationType === "mentor"` only when `isAdminEscalated === true`.
4. Published Showcase proofs normally use `AI Verified`; Published Training/escalated proofs use `Mentor Verified`.
5. Only Published proofs appear in the public directory.

### `programs.ts`

Create 10–12 programs across all category/provider/mode combinations:

- Providers: Build The Proof, named Partner Institutions, named Mentor
- Modes: Online, Offline, and a limited Hybrid example
- Price points: free preview/sample and realistic paid fees in INR
- Statuses: Draft, Pending Approval, Approved, Published, Rejected, Archived
- Rejected programs include an actionable admin reason

Example programs:

- Performance Marketing Proof Sprint — Build The Proof, Online
- Production React Portfolio Lab — CodeCraft Institute, Offline, Bengaluru
- Startup Financial Modeling Bootcamp — FinEdge Academy, Hybrid, Mumbai
- SEO Research to Client-Ready Strategy — mentor-created, Online

### `workshops.ts` and `assignments.ts`

- 3–5 workshops per featured program, with sequential order and realistic titles
- At least one live online session, recorded session, and offline venue example
- Resource metadata: guide, template, video/recording, external reading
- 1–2 assignments per relevant workshop
- Final assignment explicitly produces the Training proof and uses `isFinalProject: true`
- Submission states cover Not Started, In Progress, Submitted, Needs Changes, and Graded/Complete

### `enrollments.ts`

Create 6–8 enrollment records:

- Active at 25%, 55%, and 80% progress
- Final project required
- Project submitted / mentor verification pending
- Completed with certificate
- A no-enrollment empty-state fixture exposed through a selector or export

### `mentors.ts` and `reviews.ts`

Mentors should cover all categories with different capacity and status levels. Suggested fixtures:

- Priya Menon — Marketing, 14/20 review capacity
- Vikram Rao — Programming, 18/20 capacity
- Sana Qureshi — Finance, 7/12 capacity
- Dev Malhotra — Programming/Finance, inactive

Reviews must include:

- Unclaimed Training proof older than 24 hours
- Claimed review under 48 hours (On Track)
- 48–72 hours (Due Soon)
- Over 72 hours (Overdue)
- AI report states: Not Generated, Generating, Ready, Failed
- Completed decisions: Approved, Changes Requested, Rejected
- One Admin-escalated Showcase proof clearly flagged
- One Training review with failed AI analysis where the decision UI remains enabled

### `partners.ts`

Create 3–4 institutions with:

- Logo, description, website, city, and supported categories
- Published, pending, and rejected programs
- Different negotiated revenue shares (never imply a platform-wide fixed share)
- Learner/program/completion metrics
- Active, Pending, and Suspended examples for Admin management

### `companies.ts`

Create 3–4 companies with:

- Hiring interests across the MVP categories
- Saved candidates and saved proofs
- Company size, website, location, and descriptive profile
- Candidate notes and tags stored as company-specific saved-record metadata

### `certificates.ts`

Create at least 8 certificates:

- Valid AI Verified certificates for Showcase proofs
- Valid Mentor Verified certificates attributed to program/provider/mentor
- One Platform Verified/Admin override example
- One Revoked certificate with date and reason
- Stable public IDs such as `BTP-2026-MKT-1042`

Each valid certificate references one Published proof. The revoked example remains publicly verifiable as revoked rather than disappearing.

### `notifications.ts`

Create 12+ notifications across:

- Proof approved/published
- AI Changes Requested feedback ready
- Training proof claimed
- Mentor requested changes
- Certificate issued
- Workshop reminder
- Assignment due
- Program approval/rejection
- SLA alert
- Payout status

Include read/unread and mocked channel state for in-app, email, push, and WhatsApp/SMS where the PRD refers to four channels. No real channel integration is planned.

### `earnings.ts`

Create revenue and payout entries for mentors and partners:

- Gross enrollment amount
- Role-specific share percentage and amount
- Platform share
- Paid, Pending, Refunded, Payout Pending, and Paid Out states
- Monthly totals for charting
- Partner records use institution-specific negotiated shares
- Mentor records are described as provisional mock revenue-share examples because exact business percentages are not finalized in the PRD

### `analytics.ts`

Provide deterministic snapshots/series for:

- Verified Proof Builders toward the 1,000 goal
- Published proofs and new builders over time
- AI Verified vs Mentor Verified published split
- Showcase submissions, auto-publish rate, Changes Requested rate, average attempts, escalation rate
- Training verification funnel and mentor approval rate
- Pending, Under Review, Changes Requested, Rejected, and overdue reviews
- Program enrollments and completion rate
- Mentor SLA: median, p95, within-72h percentage
- Gross revenue, partner share, mentor share, platform share
- Public proof views, likes, bookmarks, and top categories/skills

Metrics should be plausible and mutually coherent, though they are illustrative rather than accounting-grade.

## 5. Selector and derived-view plan

`lib/mock-selectors.ts` will export pure functions such as:

```ts
getPublicProofs(filters)
getProofBySlug(slug)
getProofOwnerView(id, userId)
getProofVerificationView(id, viewerRole)
getPrograms(filters)
getProgramBySlug(slug)
getCategoryOverview(slug)
getBuilderProfile(username)
getCertificateByPublicId(publicId)
getUserDashboard(userId)
getEnrollmentsForUser(userId)
getMentorQueue(mentorId)
getMentorReviewWorkspace(proofId, mentorId)
getPartnerLearnerRoster(partnerId, filters)
getSavedCandidates(companyId, filters)
getAdminVerificationQueue(tab)
getAdminDashboardSnapshot()
```

Selectors will enforce UI visibility rules:

- Public selectors return only Published proofs and public-safe report summaries.
- Owner verification view returns raw AI report only for Showcase proofs owned by that user.
- Mentor workspace returns the mentor-only report for claimed Training reviews.
- Mentor queue excludes Showcase proofs unless explicitly Admin-escalated.
- Certificate lookup returns both Valid and Revoked records.

## 6. Mock action behavior

| Action | UI-only behavior |
|---|---|
| Save Draft | Validate only essential draft fields, show toast, navigate or remain on form |
| Submit Showcase Proof | Show mock AI Reviewing confirmation; do not run AI |
| Resubmit Changes Requested | Show a new-attempt confirmation in local state |
| Enroll | Open confirmation/sign-in dialog; no charge or persisted enrollment |
| Submit Assignment | Add selected mock file names to local state and show success |
| Claim Review | Change button/panel state for the current session |
| Mentor decision | Require notes where appropriate, show confirmation and result banner |
| Approve/reject program | Update row/dialog locally and show audit-style toast |
| Resolve AI escalation | Require a reason and display selected mock resolution |
| Save candidate/proof | Toggle local bookmark state |
| Revoke certificate | Require reason, show local Revoked state and warning |
| Mark notification read | Toggle read state locally |
| Download/share | Show a mock-success message; optionally link to public verification page |

## 7. Validation and consistency checks

During implementation, add a lightweight development validation function or test suite that checks:

- All foreign-key IDs resolve
- Dynamic slugs/public IDs are unique
- Training proofs have program IDs
- Ordinary Showcase proofs do not have program IDs or mentor reviews
- Published proofs have a verification badge and publish date
- Valid certificates point to Published proofs
- Program workshop IDs and workshop assignment IDs resolve in order
- Review SLA timestamps produce the intended On Track/Due Soon/Overdue states relative to a fixed mock “now”
- Partner earnings use each partner's own negotiated percentage

Use a fixed mock reference date (for example `2026-07-12T12:00:00+05:30`) so relative labels and SLA colors do not become inconsistent over time. Display helpers may still format records as human-friendly dates.

## 8. Mock-data acceptance criteria

- Every required page has enough data to render its default, filtered, and at least one exceptional state.
- Data is imported from central files or selectors, never copied into page components.
- All MVP categories, proof/program/payment statuses, and required verification badges appear somewhere in the UI.
- Both AI-only Showcase and mentor-led Training examples exist at multiple lifecycle stages.
- Public, owner, mentor, partner, company, and Admin views expose only the fields appropriate to that UI role.
- No fixture contains lorem ipsum or anonymous placeholder names for important records.
- Routes referenced by entity links resolve to seeded records.
- Empty-state exports/selectors exist without making the default product look empty.
