# Build The Proof UI Build Plan

## 1. Scope and planning basis

This plan covers a frontend-only, mock-data implementation of Build The Proof Phase 1 MVP. It is based on `build-the-proof-prd_v1_2.md` and the requested six application areas. No API routes, database schema, authentication provider, payment integration, or AI integration will be created in this UI phase.

The product must preserve two distinct proof workflows:

- **Showcase Flow:** a proof with `sourceFlow: "showcase"` and no program association enters AI Reviewing. Mock outcomes either auto-publish it with an **AI Verified** badge or return **Changes Requested** feedback. After three failed attempts, mock UI exposes an Admin escalation state.
- **Training Flow:** a proof with `sourceFlow: "training"` and a program/enrollment association enters Pending Verification, is claimed by a category-matched mentor, and can publish only after the mentor approves it. It receives a **Mentor Verified** badge. AI analysis is supporting information for the mentor and never a user-facing raw report.

The implementation will simulate interactions in browser state only. Buttons may update component state, open dialogs, show toasts, change tabs, or navigate, but no mutation will persist after a refresh unless deliberately backed by `localStorage` for a small demo preference such as the selected role.

## 2. Recommended frontend stack

Because the repository currently contains no application code, initialize with:

- Next.js App Router, TypeScript, and React
- Tailwind CSS
- shadcn/ui primitives where they improve accessibility and consistency
- Lucide React icons
- Recharts for mock dashboard charts if compatible with the initialized stack; otherwise lightweight CSS/SVG chart components
- Local typed mock data under `lib/mock-data`
- Static and client-rendered routes only; no API routes or server mutations

Use strict TypeScript, ESLint, accessible semantic markup, visible focus states, and reduced-motion-friendly transitions.

## 3. Overall UI architecture

```text
app/
  (public)/                 Public marketing and discovery routes
    layout.tsx
    page.tsx
    how-it-works/
    categories/
    programs/
    proofs/
    builders/
    certificates/
    mentors/
    partners/
    companies/
    contact/
  login/                    Mock role entry screen
  user/                     Proof Builder portal
    layout.tsx
  mentor/                   Mentor portal
    layout.tsx
  partner/                  Partner Institution portal
    layout.tsx
  company/                  Company portal
    layout.tsx
  super-admin/              Super Admin portal
    layout.tsx
  not-found.tsx
  error.tsx
  loading.tsx
components/
  ui/                       Base primitives
  layout/                   Public and dashboard shells
  common/                   Cross-role display and interaction patterns
  proof/
  program/
  mentor/
  partner/
  company/
  admin/
lib/
  mock-data/                Central mock entity modules
  mock-selectors.ts         Read-only joins and derived views
  navigation.ts            Typed per-role navigation definitions
  status-config.ts         Labels, colors, and icon mapping
  utils.ts
types/
  index.ts                  Shared domain and UI types
public/
  images/                   Local sample covers, avatars, logos, previews
```

Architecture rules:

1. Pages compose feature components and import data through selectors; they do not duplicate entity fixtures.
2. Cross-entity relations use stable string IDs.
3. A single status configuration drives badges, filters, timelines, and legends.
4. Role navigation is data-driven from `lib/navigation.ts`.
5. URL query parameters represent public directory/search filters where practical.
6. Dynamic routes call `notFound()` when an ID or slug is absent from mock data.
7. Mock actions are visibly labeled by context and never imply a real payment, message, verification, or certificate download occurred.

## 4. Role-based app separation

| App area | Route prefix | Primary audience | Visual identity | Primary task |
|---|---|---|---|---|
| Public website | `/` | Visitors and all roles | Light editorial shell, high-contrast indigo/teal brand accents | Discover proofs, programs, people, and trust signals |
| Proof Builder | `/user` | Students, graduates, professionals | Indigo accent, progress-oriented dashboard | Showcase work or complete training |
| Mentor | `/mentor` | Reviewers and mentor-creators | Violet accent, SLA-first queue | Review Training proofs and manage programs |
| Partner Institution | `/partner` | Training organizations | Teal accent, cohort/program views | Manage programs, learners, and revenue share |
| Company | `/company` | Talent teams | Blue accent, search-led layout | Discover and save proof-backed candidates |
| Super Admin | `/super-admin` | Platform operators | Slate/amber accent, dense operations UI | Govern users, content, verification, and metrics |

The apps share design tokens and components but have separate layouts, navigation definitions, page titles, dashboard priorities, accent tokens, and mobile sidebar state. A persistent development-only `RoleSwitcher` allows moving between mock portals and the public site.

## 5. Navigation structure

### Public navigation

- Logo → Home
- How It Works
- Categories
- Programs
- Proofs
- For Mentors
- For Partners
- For Companies
- Search affordance
- Sign In → mock login
- Primary CTA → Showcase Existing Work
- Mobile: menu drawer with the same destinations

### Proof Builder sidebar

- Dashboard
- My Proofs
- My Programs
- Certificates
- Notifications
- Settings
- Primary action: Upload Existing Proof

### Mentor sidebar

- Dashboard
- Verification Queue
- Review History
- My Programs
- Earnings
- Profile
- Primary action: Create Program

### Partner sidebar

- Dashboard
- My Programs
- Approval Status
- Learners
- Earnings
- Institution Profile
- Primary action: Create Program

### Company sidebar

- Dashboard
- Candidate Search
- Saved Candidates
- Saved Proofs
- Company Profile

### Super Admin sidebar

- Dashboard
- Users
- Categories
- Programs
- Program Approvals
- Mentors
- Partners
- Proofs
- Verification
- Certificates
- Analytics
- Settings

All dashboard shells also provide breadcrumbs, page-level search or commands where useful, notifications, profile menu, role switcher, and a mobile sidebar trigger.

## 6. Layout structure

### Public shell

- Sticky header with responsive navigation
- Full-width main content with consistent `max-width` containers
- Marketing pages use generous vertical rhythm and alternating surfaces
- Directory/detail pages use denser content containers and optional sticky filters/summary panels
- Multi-column footer with product, audience, resource, and legal placeholders

### Dashboard shell

- Desktop: fixed/collapsible left sidebar, sticky topbar, scrollable content canvas
- Tablet: compact icon sidebar or drawer depending on width
- Mobile: off-canvas navigation, single-column page content, bottom-safe actions for long forms where useful
- Standard page anatomy: breadcrumb → `PageHeader`/actions → optional filter bar → content sections → empty/error examples
- Tables sit in horizontally scrollable containers and switch to purpose-built cards on small screens when row comprehension would otherwise suffer

### Detail and form pages

- Desktop detail views use a main/aside grid, with status or action summary in a sticky aside
- Forms use grouped fieldsets, help text, inline validation examples, and a sticky or repeated action row
- Review page uses proof viewer + review context + decision panel, collapsing to tabs/accordions on mobile

## 7. Design system direction

### Brand and visual language

- Tone: credible, evidence-led, optimistic, and professional
- Primary palette: deep indigo with teal success accents; role accents remain subtle
- Neutrals: slate surfaces and borders; destructive red, warning amber, informational blue
- Typography: a modern sans-serif with strong number and heading legibility
- Shape: medium-radius cards, pills for concise statuses only, restrained shadows
- Motion: short opacity/translate transitions; respect `prefers-reduced-motion`

### Status semantics

- Proof: Draft, AI Reviewing (PRD-specific processing state), Pending Verification, Under Review, Changes Requested, Verified, Published, Rejected
- Program: Draft, Pending Approval, Approved, Published, Rejected, Archived
- Verification: AI Verified, Mentor Verified, Platform Verified, Pending Verification
- Revenue: Paid, Pending, Refunded, Payout Pending, Paid Out
- Certificate: Valid, Revoked
- SLA: On Track, Due Soon, Overdue, Unclaimed 24h+

Color is never the only status indicator; each badge includes a text label and, where useful, an icon.

## 8. Reusable component inventory

### Layout

- `PublicHeader`, `PublicFooter`
- `DashboardShell`, `DashboardSidebar`, `DashboardTopbar`
- `MobileNav`, `Breadcrumbs`, `RoleSwitcher`, `PortalIdentity`

### Common

- `PageHeader`, `SectionHeader`, `MetricCard`, `StatGrid`
- `StatusBadge`, `VerificationBadge`, `SLAStatusBadge`
- `SearchInput`, `FilterBar`, `ActiveFilterChips`, `SortSelect`
- `DataTable`, `ResponsiveRecordList`, `PaginationMock`
- `EmptyState`, `LoadingSkeleton`, `ErrorState`, `ConfirmDialogMock`
- `ProgressBar`, `Timeline`, `AvatarStack`, `TagList`
- `NotificationItem`, `ActivityFeed`, `FileDropzoneMock`

### Proof

- `ProofCard`, `ProofViewer`, `ProofFileList`, `ProofUploadMockForm`
- `ProofStatusTimeline`, `VerificationSummaryCard`, `AIReportCard`
- `ProofActionBar`, `CommentThreadMock`, `CertificateCard`

### Program and learning

- `ProgramCard`, `ProgramProgress`, `EnrollmentCard`
- `WorkshopList`, `WorkshopAccordion`, `AssignmentCard`
- `ProgramBuilderForm`, `WorkshopEditorMock`, `AssignmentEditorMock`
- `ProviderBadge`, `DeliveryModeBadge`

### Mentor

- `MentorQueueTable`, `MentorReviewPanel`, `MentorDecisionBox`
- `AIReportStatus`, `ReviewHistoryTable`, `InlineCommentMock`

### Partner

- `LearnerRosterTable`, `CohortProgressSummary`, `PartnerEarningsCard`

### Company

- `CandidateCard`, `CandidateFilterPanel`, `SavedCandidateTable`, `HiringInterestForm`

### Admin

- `AdminMetricGrid`, `UserManagementTable`, `ProgramApprovalTable`
- `VerificationOversightTable`, `EscalationResolutionDialogMock`
- `CertificateManagementTable`, `AnalyticsChartMock`, `SettingsPanel`

## 9. Mock state and interaction strategy

- All canonical records live in typed modules under `lib/mock-data`.
- Pages obtain joined view models through pure selector functions.
- Client state handles searches, filters, selected tabs, expanded rows, dialogs, mock upload lists, form drafts, bookmark toggles, notification read state, and mock decisions.
- Public proof filters are mirrored to query parameters for shareable-demo behavior.
- Mutating mock actions show a toast and update in-memory state only. Destructive-looking actions require a confirmation dialog.
- Role switching navigates to each role dashboard. It does not represent security or real authorization.
- Loading, empty, and error components are demonstrated on selected list/detail pages via deterministic query flags or component examples, without affecting the default polished state.

## 10. Responsive behavior

Use mobile-first breakpoints and verify at approximately 375px, 768px, 1024px, and 1440px.

- Public hero CTAs stack on mobile; grids move from 1 → 2 → 3/4 columns.
- Public filters use a mobile sheet; desktop directories use a sidebar or horizontal filter bar.
- Dashboard sidebars become off-canvas below desktop width.
- Metric grids move from 1–2 columns on mobile/tablet to 4–5 on desktop.
- Tables either scroll horizontally with a visible affordance or transform into record cards.
- Proof/program detail sidebars move below primary content on smaller screens.
- Review workspace becomes tabbed sections (`Proof`, `Context`, `Decision`) on mobile.
- Forms use one column on mobile, two where appropriate on desktop, and maintain 44px minimum touch targets.
- Charts retain readable labels, use simplified axes on mobile, and include text summaries for accessibility.

## 11. Accessibility requirements

- One logical `h1` per page and ordered headings
- Keyboard-operable menus, dialogs, tabs, filters, file upload mocks, and form controls
- Programmatic labels and descriptions for all inputs
- Visible focus rings and skip-to-content link
- Accessible names for icon-only buttons
- Status and validation messaging announced appropriately
- Minimum WCAG AA color contrast target
- Tables include captions or accessible headings and scoped headers
- Charts include adjacent textual summaries
- Images have useful alt text; decorative imagery has empty alt text

## 12. Build order and implementation milestones

### Milestone 0 — Foundation

1. Initialize Next.js/TypeScript/Tailwind and UI primitives.
2. Add design tokens, global styles, fonts, lint/build scripts.
3. Add shared domain types and status configuration.
4. Add all centralized mock data and selector functions.

Exit criteria: strict types compile; mock relationships validate; base primitives render.

### Milestone 1 — Shared shells and patterns

1. Build public shell and all six navigation definitions.
2. Build dashboard shell, sidebars, topbar, role switcher, breadcrumbs.
3. Build common cards, badges, tables, filters, timeline, progress, empty/loading/error patterns.

Exit criteria: every portal shell is responsive and keyboard navigable.

### Milestone 2 — Public website

Build home, educational/role landing pages, categories, programs, proof directory/detail, builder profile, certificate verification, and contact.

Exit criteria: all public navigation and discovery journeys are connected; dynamic unknown slugs/IDs show 404.

### Milestone 3 — Proof Builder portal

Build dashboard, proof upload/edit/detail/verification, learning program pages, assignment submission, certificates, notifications, and settings.

Exit criteria: both Showcase and Training paths are visually and textually distinct throughout.

### Milestone 4 — Mentor portal

Build dashboard, Training-only queue, review workspace, history, program builder, earnings, and profile.

Exit criteria: queue constraints, SLA states, AI-report visibility, and decision mock flow match the PRD.

### Milestone 5 — Partner portal

Build dashboard, program management/builder, approval status, learner roster, earnings, and profile.

Exit criteria: program approval gating, negotiated revenue split, and learner progression are visible.

### Milestone 6 — Company portal

Build dashboard, candidate discovery, saved candidates/proofs, and profile.

Exit criteria: proof-first candidate discovery supports combined mock filters.

### Milestone 7 — Super Admin portal

Build all governance tables, approval queues, AI escalation and mentor verification oversight, certificates, analytics, and settings.

Exit criteria: dual verification funnels and exception handling are clear and operationally distinct.

### Milestone 8 — Polish and verification

1. Check all links and breadcrumb paths.
2. Test responsive layouts and keyboard navigation.
3. Validate empty/loading/error variants.
4. Run format, lint, TypeScript, and production build.
5. Remove accidental placeholder or backend language.

Exit criteria: `npm run build` and lint/type checks pass with no blank required pages.

## 13. Cross-page acceptance criteria

The UI build is acceptable when:

- Every required route in `ui-route-map.md` resolves and is reachable through navigation or contextual links.
- Every page contains product-specific mock content and a meaningful default state.
- Showcase and Training proofs cannot be confused: origin, verification path, report visibility, status timeline, and badge are consistent.
- Mentor queues contain Training proofs only, except one clearly tagged Admin-escalated Showcase example.
- Mentor review UI remains usable when the mock AI report is unavailable.
- Partner- and mentor-created programs show Pending Approval before public availability.
- Public directories expose combinable filters, and proof filters can be reflected in the URL.
- Certificates visibly distinguish Valid and Revoked records and link to the related proof.
- Admin analytics represent Verified Proof Builders, verification-type split, program completion, SLA, revenue, and public views.
- No page performs a real API call, real authentication, payment, AI evaluation, email, file upload, or certificate generation.
- TypeScript, lint, and production build checks pass.

## 14. Assumptions and decisions

1. **Planning-only run:** no application code is created during this run.
2. **Currency:** mock commercial figures use INR because the working context is India; currency formatting is centralized so it can be changed later.
3. **Auth:** `/login` is a mock role chooser. Protected-route behavior is not implemented.
4. **Enrollment/payment:** Enroll and payout controls are UI demonstrations only.
5. **AI terminology:** `AI Reviewing` is retained as a Showcase-specific state from the PRD, even though the supplied general status list says Pending Verification. Both are represented intentionally.
6. **Platform Verified:** included for Admin override/system-issued examples, while normal Showcase and Training outputs use AI Verified and Mentor Verified respectively.
7. **Programs:** Mentor and Partner create/edit experiences reuse the same core program builder with role-specific provider and revenue sections.
8. **Public comments and social actions:** displayed as mock interactions without persistence.
9. **Images/files:** local static assets and generated preview treatments will stand in for real uploaded files.
10. **Data scale:** mock tables contain enough records for filters and pagination controls to feel realistic without trying to simulate production volume.
