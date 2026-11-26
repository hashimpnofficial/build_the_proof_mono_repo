# Build The Proof UI Route Map

> **Status (2026-11-03): this is the original mock-era plan for five dashboards and does not describe what is deployed.** Only three apps exist: the public site (`buildtheproof.in`), the Proof Builder workspace (`/user/*`, served at `builder.buildtheproof.in`) and the Company workspace (`/company/*`, at `company.buildtheproof.in`). There is no Mentor, Partner or Super Admin app, so the `/mentor`, `/partner` and `/super-admin` routes below are not built. Signup is `buildtheproof.in/signup`, and company invitation emails link to `company.buildtheproof.in/invite?token=...`.

## Route conventions

- Next.js App Router is the planned router.
- The `(public)` route group supplies the marketing header/footer without changing public URLs.
- Each portal owns a `layout.tsx` with its own navigation and accent treatment.
- Dynamic route fixtures use stable readable IDs/slugs from `lib/mock-data`.
- `/user`, `/mentor`, `/partner`, `/company`, and `/super-admin` redirect to their respective dashboard routes.
- Unknown dynamic IDs/slugs use the global `not-found.tsx` experience.
- Filterable list routes use query parameters for demo state where useful.

## 1. Public website

| Route | Page | Primary navigation/entry | Key onward links |
|---|---|---|---|
| `/` | Home | Logo, direct visit | How It Works, Categories, Programs, Proofs, role landing pages, `/user/proofs/new` |
| `/how-it-works` | How It Works | Public header, home sections | Showcase upload, Programs, Proof Directory, certificate example |
| `/categories` | Categories Index | Public header | `/categories/marketing`, `/categories/programming`, `/categories/finance` |
| `/categories/[slug]` | Category Detail | Category cards, filter links | Category-filtered Programs and Proofs, relevant program/proof detail |
| `/programs` | Programs Listing | Public header, category details | `/programs/[slug]`, mock enroll action |
| `/programs/[slug]` | Program Detail | Program cards | Provider info, mock enroll → user program area/login |
| `/proofs` | Proof Directory | Public header, category details | `/proofs/[slug]`, builder profiles |
| `/proofs/[slug]` | Public Proof Page | Proof cards, certificate, builder profile | Author profile, certificate verification, related proofs |
| `/builders/[username]` | Proof Builder Profile | Proof author links, company search | Builder proofs, certificate verification |
| `/certificates/verify/[certificateId]` | Certificate Verify | Certificate cards/links | Related proof, holder profile |
| `/mentors` | Mentor Landing Page | Public header/home CTA | Mock sign in → mentor dashboard, programs |
| `/partners` | Partner Landing Page | Public header/home CTA | Mock sign in → partner dashboard, contact |
| `/companies` | Company Landing Page | Public header/home CTA | Mock sign in → company dashboard, Proof Directory |
| `/contact` | Contact Page | Footer/header | Audience selector and mock submit confirmation |
| `/login` | Mock Login & Role Switch | Sign In, protected CTA demos | Selected role dashboard |

### Public query parameters

```text
/programs?q=&category=&providerType=&deliveryMode=&price=&sort=
/proofs?q=&category=&program=&provider=&deliveryMode=&skill=&verificationType=&date=&sort=
```

The default view remains fully populated. Active query values appear as removable filter chips.

## 2. Proof Builder app

| Route | Page | Sidebar parent | Key onward links/actions |
|---|---|---|---|
| `/user` | Redirect | — | `/user/dashboard` |
| `/user/dashboard` | User Dashboard | Dashboard | New proof, proof detail, program learning, certificates, notifications |
| `/user/proofs` | My Proofs | My Proofs | New proof, proof owner detail, edit, verification status |
| `/user/proofs/new` | Upload Existing Proof | My Proofs | Save Draft/Submit mock → owner detail/status |
| `/user/proofs/[id]` | Private Proof Detail | My Proofs | Edit, verification, public preview when Published |
| `/user/proofs/[id]/edit` | Proof Edit | My Proofs | Save/Resubmit mock → detail or verification |
| `/user/proofs/[id]/verification` | Verification Status / AI Report | My Proofs | Edit & Resubmit for Showcase; proof detail |
| `/user/programs` | My Programs | My Programs | Enrollment learning page |
| `/user/programs/[enrollmentId]` | Program Learning Page | My Programs | Workshop detail, assignment submission, final proof |
| `/user/programs/[enrollmentId]/workshops/[workshopId]` | Workshop Detail | My Programs | Resources, next workshop, assignment CTA |
| `/user/assignments/[assignmentId]/submit` | Assignment Submit | My Programs | Mock submit → learning page |
| `/user/certificates` | Certificates | Certificates | Public verification and proof links |
| `/user/notifications` | Notifications | Notifications | Contextual proof/program/review links |
| `/user/settings` | Settings | Settings | Profile/account/preferences tabs |

## 3. Mentor app

| Route | Page | Sidebar parent | Key onward links/actions |
|---|---|---|---|
| `/mentor` | Redirect | — | `/mentor/dashboard` |
| `/mentor/dashboard` | Mentor Dashboard | Dashboard | Queue, urgent review, programs, earnings |
| `/mentor/queue` | Verification Queue | Verification Queue | Claim/Review → review page |
| `/mentor/reviews/[proofId]` | Mentor Review | Verification Queue | Mock Approve/Request Changes/Reject, history |
| `/mentor/history` | Review History | Review History | Reviewed proof detail/public proof |
| `/mentor/programs` | My Programs | My Programs | Create and edit program |
| `/mentor/programs/new` | Create Program | My Programs | Save draft/submit for approval mock |
| `/mentor/programs/[id]/edit` | Edit Program | My Programs | Resubmit/publish-status return |
| `/mentor/earnings` | Earnings | Earnings | Payout-history filters |
| `/mentor/profile` | Mentor Profile | Profile | Mock profile edit, public preview |

Queue rule: ordinary records are Training proofs matching mentor categories. A Showcase record can appear only when `isAdminEscalated: true` and must display **Escalated from AI Verification**.

## 4. Partner Institution app

| Route | Page | Sidebar parent | Key onward links/actions |
|---|---|---|---|
| `/partner` | Redirect | — | `/partner/dashboard` |
| `/partner/dashboard` | Partner Dashboard | Dashboard | Programs, approvals, learners, earnings |
| `/partner/programs` | My Programs | My Programs | Create/edit program, approval detail state |
| `/partner/programs/new` | Create Program | My Programs | Save draft/submit for approval mock |
| `/partner/programs/[id]/edit` | Edit Program | My Programs | Resubmit for approval mock |
| `/partner/approvals` | Approval Status | Approval Status | Edit rejected/pending program |
| `/partner/learners` | Learner Roster | Learners | Program filter, learner/proof context |
| `/partner/earnings` | Earnings | Earnings | Revenue/payout filters |
| `/partner/profile` | Institution Profile | Institution Profile | Mock edit/public preview |

## 5. Company app

| Route | Page | Sidebar parent | Key onward links/actions |
|---|---|---|---|
| `/company` | Redirect | — | `/company/dashboard` |
| `/company/dashboard` | Company Dashboard | Dashboard | Candidate search, saved candidates/proofs |
| `/company/search` | Candidate Search | Candidate Search | Builder profile, proof page, save mock action |
| `/company/saved-candidates` | Saved Candidates | Saved Candidates | Builder profile, notes/tags mock editor |
| `/company/saved-proofs` | Saved Proofs | Saved Proofs | Public proof detail, builder profile |
| `/company/profile` | Company Profile | Company Profile | Mock company/hiring-interest save |

### Company search query parameters

```text
/company/search?q=&category=&skill=&verificationType=&availability=&sort=
```

## 6. Super Admin app

| Route | Page | Sidebar parent | Key onward links/actions |
|---|---|---|---|
| `/super-admin` | Redirect | — | `/super-admin/dashboard` |
| `/super-admin/dashboard` | Super Admin Dashboard | Dashboard | Users, approvals, verification, analytics |
| `/super-admin/users` | User Management | Users | Mock view/suspend/reactivate actions |
| `/super-admin/categories` | Category Management | Categories | Mock category/skill drawers |
| `/super-admin/programs` | Program Management | Programs | Program detail context, approval queue |
| `/super-admin/program-approvals` | Program Approval Queue | Program Approvals | Mock approve/reject dialog |
| `/super-admin/mentors` | Mentor Management | Mentors | Mock status/capacity actions |
| `/super-admin/partners` | Partner Management | Partners | Mock partner/status/split detail |
| `/super-admin/proofs` | Proof Management | Proofs | Public proof, owner, moderation dialog |
| `/super-admin/verification` | Verification Oversight | Verification | AI escalation resolution, manual mentor assignment |
| `/super-admin/certificates` | Certificate Management | Certificates | Verify route, revoke confirmation mock |
| `/super-admin/analytics` | Analytics | Analytics | Date/category/verification filters |
| `/super-admin/settings` | Settings | Settings | File, verification, notifications, feature flags |

### Verification Oversight tabs

```text
/super-admin/verification?tab=ai-escalations
/super-admin/verification?tab=pending
/super-admin/verification?tab=under-review
/super-admin/verification?tab=changes-requested
/super-admin/verification?tab=rejected
/super-admin/verification?tab=overdue
```

## 7. Navigation and linking acceptance criteria

- Every sidebar link has active-state styling for its route subtree.
- Dynamic child pages preserve a breadcrumb back to their list/parent page.
- Public cards use real mock slugs/IDs and never link to `#` for core navigation.
- Dashboard cards and recent-activity rows link to the relevant detail page when the entity has one.
- All portal logos link to that portal's dashboard; the role switcher is the explicit route between portals.
- On mobile, activating a navigation item closes the drawer and moves focus appropriately.
- Unknown dynamic fixtures show the shared 404 with a useful route back.
- Mock action buttons that do not navigate are labeled and provide feedback rather than silently doing nothing.

## 8. Route count summary

| Area | Implemented pages excluding redirects | Redirects |
|---|---:|---:|
| Public and mock login | 15 | 0 |
| Proof Builder | 13 | 1 |
| Mentor | 9 | 1 |
| Partner | 8 | 1 |
| Company | 5 | 1 |
| Super Admin | 12 | 1 |
| **Total** | **62** | **5** |
