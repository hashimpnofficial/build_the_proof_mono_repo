# Current State Analysis

What exists in `build-proof-repos` as of this analysis. Everything here was verified by reading the source; nothing is inferred from the README or the planning documents.

---

## 1. Repository structure — it is not a monorepo

The folder contains **six independent Next.js repositories**, each with its own `.git`, its own `package.json`, and its own `node_modules`. There is **no root `package.json`**, no workspace configuration, and no shared build.

| App | Folder | Dev port | Role served |
|---|---|---:|---|
| Public website | `public/` | 5001 | anonymous visitors |
| Proof Builder | `proof-builder/` | 5002 | `user` (student / skill-proof creator) |
| Mentor | `mentor/` | 5003 | `mentor` |
| Partner Institution | `partner/` | 5004 | `partner` |
| Company | `company/` | 5005 | `company` |
| Super Admin | `admin/` | 5006 | `admin` |

### The root README describes infrastructure that does not exist

`README.md` presents this folder as a "QA / E2E suite". Verified reality:

| README claim | Reality |
|---|---|
| `tests/` with Playwright specs `0N-*.spec.ts` | **Does not exist** |
| `tests/rules/` Firestore rules tests | **Does not exist** |
| `tests/helpers.ts` | **Does not exist** |
| `scripts/seed-firebase.mjs` at root | **Does not exist at root** — six per-app copies only |
| `firebase.json`, `firestore.rules`, etc. at root | **Do not exist at root** — six per-app copies only |
| `npm run emulators`, `npm run test:e2e`, `npm run test:rules` | **No root `package.json`** — none of these can run |
| `npx playwright test` | **No `playwright.config.*`, no `@playwright/test` dependency anywhere** |

**There is zero automated test coverage of any kind in this tree.** The authorization behaviour encoded in `firestore.rules` has no test suite to check a port against; §5 of this document is the only written record of it.

### Every shared file is byte-identical across all six repos

Verified by md5. `firestore.rules`, `firestore.indexes.json`, `storage.rules`, `firebase.json`, `.firebaserc`, `.env`, `.env.example`, `scripts/seed-firebase.mjs`, `scripts/setup-env.mjs`, `types/index.ts`, `lib/role-apps.ts`, `lib/firebase/client.ts`, `lib/firebase/demo-auth.ts` — all identical, six times over.

Two files **differ** per app: `lib/navigation.ts` (absent in `public`) and `lib/firebase/data.ts` (six divergent copies, 368–472 lines each, containing all the business logic).

---

## 2. Proof Builder app (`proof-builder/`)

**Scale:** 17 source files, ~860 LOC. Single git commit.

### Routing — one catch-all and a string switch

There are six files in `app/`. Routing is a single catch-all that dispatches inside a client component.

| File | Route | Behaviour |
|---|---|---|
| `app/layout.tsx` | root | wraps in `RoleLayout` → `PortalShell` |
| `app/page.tsx` | `/` | `redirect("/user/dashboard")` |
| `app/user/page.tsx` | `/user` | `redirect("/user/dashboard")` |
| `app/user/[...slug]/page.tsx` | `/user/*` | renders `<PortalPage segments={slug}/>` |
| `app/loading.tsx`, `error.tsx`, `not-found.tsx` | — | shells |

The real dispatch is `components/portal/portal-pages.tsx:26-35`:

```tsx
if (page === "dashboard")                            return <UserDashboard .../>;
if (page === "proofs" && segments[1] === "new")      return <ProofForm .../>;
if (page === "proofs" && segments.length === 1)      return <UserProofs .../>;
if (page === "proofs" && segments[1])                return <OwnerProofPage id={segments[1]} .../>;
if (page === "programs" && segments.length === 1)    return <UserPrograms .../>;
if (page === "programs" && segments[1])              return <LearningPage .../>;
if (page === "certificates")                         return <UserCertificates .../>;
if (page === "notifications")                        return <NotificationsPage .../>;
if (page === "settings")                             return <SettingsPage .../>;
return <Unknown/>;
```

Nav is flat, **7 items** (`lib/navigation.ts`): Dashboard · My proofs · Create proof · My programs · Certificates · Notifications · Settings. There is no `My Work > Proofs > All Proofs` hierarchy — that is target state from the v2 document, not current state.

**Every nav entry is a real implementation.** There are no "coming soon" stubs; the only fallback is `Unknown()`.

### Gate chain before any page renders (`portal-pages.tsx:14-25`)

```tsx
if (authProfile.loading)                        return <EmptyState title="Checking your session"/>;
if (!authProfile.firebaseUser)                  return <LoginForm/>;
if (!authProfile.profile)                       return <EmptyState title="No profile found"/>;
if (authProfile.profile.role !== "user")        return <WrongWorkspace expected="user"/>;
if (appData.loading)                            return <EmptyState title="Loading Firebase data"/>;
if (appData.error)                              return <EmptyState title="Firebase is not ready"/>;
```

Login renders **inline instead of the page** — there is no `/login` route in this app.

### Proof-related components

| File | Notes |
|---|---|
| `components/portal/portal-pages.tsx` (209 L) | **The entire app.** Only `PortalPage` is exported; `UserDashboard`, `UserProofs`, `ProofForm`, `OwnerProofPage`, etc. are module-private, so nothing is independently testable |
| `components/common/index.tsx` (58 L) | `ProofCard` is the core proof presenter; `StatusBadge` / `VerificationBadge` render `status` / `badge` |
| `components/portal/shared.tsx` (29 L) | `FileRow` renders `proof.files[]`; `TimelineItem` renders the status timeline; 6 of 17 exports are dead |
| `components/layout/portal-shell.tsx` | Calls `useAuthProfile()` a **second time**, so two auth listeners + two profile snapshots run per page |
| `components/auth/auth-guard.tsx` | Despite the name, contains no guard — only a `WrongWorkspace` empty state |

---

## 3. Company app (`company/`)

**Scale:** ~1,535 LOC across 21 files. Single git commit.

### The hiring domain does not exist

A grep across all six repos for `opportunit|applicant|application|shortlist|pipeline|interview|offer|challenge|recruiter|teamMember|jobPost|vacanc|hiring|employer` returns **only**: the word "challenge" as a free-text field on `Proof`, `applicationDefault` (a `firebase-admin` import), and the string `"Hiring partner…"` in seed data.

There is **no** `Company`, `Opportunity`, `Job`, `Application`, `Candidate`, `Interview`, `Offer`, `TeamMember`, or `Recruiter` type anywhere. There is **no `companies` collection**. A company is a `profiles` row with `role: "company"`.

### What the app actually is

A three-page read-only talent-search client:

| URL | Component | What it does |
|---|---|---|
| `/company/dashboard` | `CompanyDashboard` | 4 metric cards + 6 builder cards, all computed client-side |
| `/company/search` | `CandidateSearch` | in-memory substring filter over the **entire** `profiles` collection |
| `/company/profile` | `SettingsPage` | the only write in the app |

Nav is **3 items**. `/company/<anything-else>` falls through to the dashboard rather than 404-ing — `Unknown()` exists in `shared.tsx:30` but is never imported.

Two routes specified in `ui-route-map.md` (`/company/saved-candidates`, `/company/saved-proofs`) have **no file, no stub, nothing**.

### The one write in the whole app

```ts
// company/lib/firebase/data.ts:364
export async function updateUserProfile(uid: string, updates: {
  name: string; email: string; phone: string; location: string; headline: string; bio: string
}) {
  await updateDoc(doc(db, "profiles", uid), { ...updates, updatedAt: new Date().toISOString() });
}
```

### Company read path (`company/lib/firebase/data.ts:118-120`)

```ts
["users",      collection(firestore, "profiles")],                              // FULL COLLECTION SCAN
["categories", collection(firestore, "categories")],
["proofs",     query(collection(firestore, "proofs"), where("status", "==", "Published"))],
```

The entire `profiles` collection is downloaded to every company client and filtered in JavaScript. Server-side search and pagination are **new behaviour**, not a port.

---

## 4. The shared data model — `types/index.ts`

Identical in all six apps (md5 `0db6418b…`), 91 lines.

```ts
export type CategorySlug   = "marketing" | "programming" | "finance";
export type UserRole       = "user" | "mentor" | "partner" | "company" | "admin";
export type ProofStatus    = "Draft" | "Pending Verification" | "Under Review"
                           | "Changes Requested" | "Verified" | "Published" | "Rejected";
export type ProgramStatus  = "Draft" | "Pending Approval" | "Approved" | "Published"
                           | "Rejected" | "Archived";
export type VerificationBadge = string;          // ← untyped
export type RevenueStatus  = "Paid" | "Pending" | "Refunded" | "Payout Pending" | "Paid Out";
export type DeliveryMode   = "Online" | "Offline" | "Hybrid";
export type ProviderType   = "Build The Proof" | "Partner Institution" | "Mentor";
export type EnrollmentStatus = "In progress" | "Complete" | "Dropped";
export type BatchStatus    = "Open" | "Full" | "Closed";
```

### `Proof` — verbatim

```ts
export interface Proof {
  id: string; slug: string; ownerId: string; owner: string; ownerInitials: string;
  title: string; description: string; category: CategorySlug; skills: string[];
  sourceFlow: "showcase" | "training"; programId?: string; program?: string;
  enrollmentId?: string; batchId?: string;
  provider?: string; deliveryMode?: DeliveryMode; status: ProofStatus;
  badge: VerificationBadge; score?: number; publishedAt?: string; submittedAt: string;
  views: number; likes: number; comments: number; attempts?: number; escalated?: boolean;
  cover: string; files: { name: string; type: string; size: string; url: string }[];
  role?: string; timeline?: string; tools?: string[]; contribution?: string;
  outcome?: string; challenge?: string; links?: string[]; reviewNotes?: string;
}
```

An undeclared-but-written field exists: **`updatedAt`**.

### `User` — the polymorphic profile serving all five roles

```ts
export interface User {
  id: string; username: string; name: string; initials: string; headline: string;
  bio: string; location: string; categories: CategorySlug[]; skills: string[];
  proofCount: number; certificateCount: number; availability?: string;
  email?: string; phone?: string; website?: string; education?: Education[];
  experience?: Experience[]; socialLinks?: SocialLink[];
  role?: UserRole; uid?: string; resumeUrl?: string;
}
```

Splitting `Company` out of `User` is a real schema decision, not a rename. Today `profileId === authUid === companyId`.

### Type-vs-runtime mismatches

| Declared | Runtime reality |
|---|---|
| `ProofStatus` has 7 values | only `Draft`, `Pending Verification`, `Published`, `Changes Requested`, `Rejected` are ever written. **`Under Review` and `Verified` are dead** |
| `ProgramStatus` has 6 values | only `Pending Approval`, `Published`, `Rejected` are written |
| `VerificationBadge = string` | observed values: `"Verified"`, `"Mentor Verified"`, `"Pending Verification"` |
| `User` has no `updatedAt` | every write sets it |
| `badgeClass()` in `lib/utils.ts` handles `"Active"`, `"Suspended"` | neither appears in any type |
| `Earning` / `RevenueStatus` | **no collection, no seed data, no rules** — UI-mock-only |

### Every date is a string, in inconsistent formats

| Format | Where |
|---|---|
| ISO 8601 | `updatedAt`, `approvedAt`, `joinedAt` at runtime |
| Display | `"2 Jul 2026"`, `"5 Aug 2026"` — `publishedAt`, `submittedAt`, `issuedAt`, `startDate`, `endDate`, `nextCohort` |
| Literal | `"Today"` (`notification.time`), `"TBA"` (`nextCohort`) |
| Free text | `"May-Jun 2026 - 6 weeks"` (`proof.timeline`) |
| Server timestamp | `proofs.updatedAt` only — and `normalizeDates` converts it back to an ISO string on read |

**This is the single largest normalization job in the migration.**

---

## 5. Firestore collections and the authorization model

All Firestore access is confined to `lib/firebase/data.ts` in each app. **Zero inline Firestore calls in any component or page.**

### Collections (11)

| Collection | Doc ID convention | Notes |
|---|---|---|
| `categories` | category slug | seed-only writes |
| `profiles` | Firebase Auth `uid`, or a literal like `u-arjun` | **not** `users`; serves all five roles |
| `programs` | auto-id or `p-*` | |
| `programs/{id}/batches` | auto-id or `b-*` | **subcollection**, matched via recursive wildcard so `collectionGroup` queries authorize |
| `enrollments` | **deterministic** `${studentId}_${programId}` | idempotency by construction |
| `progress` | **same id as the enrollment** | 1:1 |
| `proofs` | auto-id (showcase) or `${enrollmentId}-final` (training) | |
| `reviews` | auto-id | never seeded; runtime only |
| `certificates` | `BTP-2026-MKT-1042` in seed, **auto-id at runtime** | inconsistent |
| `notifications` | auto-id or `n-*` | |
| `messages` | auto-id | rules + `public` app only |

### Query characteristics

**There is not a single `orderBy` in the entire codebase.** No `limit`, no cursors, no pagination. `firestore.indexes.json` declares `"indexes": []` with only two collection-group field overrides (`batches.programStatus`, `batches.mentorId`).

All sorting and filtering is client-side and in-memory. Every list is a realtime `onSnapshot` subscription — there is **zero request/response fetching and zero client cache**.

### Authorization — `firestore.rules`, 187 lines

Role is resolved by a `get()` on the caller's own profile document, not from a token claim:

```
function myProfile() { return get(/databases/$(database)/documents/profiles/$(request.auth.uid)).data; }
function myRole()    { return isSignedIn() && exists(...) ? myProfile().role : null; }
function isAdmin()   { return myRole() == 'admin'; }
function isMentor()  { return myRole() == 'mentor'; }
```

**Only `admin` and `mentor` are privileged.** There is **no `company` branch anywhere in the rules** — a company account has exactly the same permissions as any signed-in user. `partner` likewise.

#### The 11 status/field write restrictions (the de-facto authorization spec)

1. **Programs** — create is forced to `status == 'Pending Approval'` and `mentorId == auth.uid`.
2. **Programs** — a mentor may edit their own program only while `status != 'Published'`, and may never touch `status`, `approvedAt`, `rejectionReason`.
3. **Programs** — any signed-in user may update **only** `['enrollments','updatedAt']`.
4. **Batches** — any signed-in user may update **only** `['enrolledCount','status']`.
5. **Proofs** — the owner may edit only while `status != 'Published'` **and** may never write `status == 'Published'`.
6. **Proofs** — any signed-in user may update **only** `['likes']`, and only when `status == 'Published'`.
7. **Proofs** — the owner may delete only when `status == 'Draft'`; admin may delete any.
8. **Enrollments** — the student may update only `['proofId','batchId','progressPercent','status','completedAt']`; the mentor is unrestricted.
9. **Progress** — the student may update only `['batchId','updatedAt']`; the mentor is unrestricted.
10. **Notifications** — the recipient may update only `['read']`.
11. **Reads gated on status** — `programs` public only if `Published`; `batches` only if `programStatus == 'Published'`; `proofs` only if `status == 'Published'`. `profiles`, `categories`, `certificates` are **fully world-readable**.

#### Profile field allowlist (prevents self-promotion)

The owner may update only:

```
name · initials · headline · bio · location · categories · skills · availability
email · phone · website · education · experience · socialLinks · resumeUrl · updatedAt
```

**`role`, `proofCount`, `certificateCount`, `username` are NOT in the list** — a user cannot self-promote or self-inflate counts. A mentor may separately bump `proofCount` only.

#### Security holes visible in the rules

These exist only because Firestore cannot run server logic. They are **not** to be ported:

- Rules 3, 4 and 6 let *any* signed-in user increment `enrollments`, `enrolledCount`, and `likes` on *any* document, and flip a batch's `status`.
- `notifications` has `allow create: if isSignedIn()` — anyone may write a notification to anyone.
- Rule 11's proof read grant includes bare `isMentor()`, so **every mentor can read every proof** regardless of owner or status.

---

## 6. Firebase Auth

- **Email/password only.** No OAuth, no magic link, no MFA, no signup flow, no password reset. Accounts are created by the seed script via `auth.createUser({ email, password, emailVerified: true })`.
- **No custom claims anywhere.** Zero occurrences of `getIdTokenResult`, `setCustomUserClaims`, or `verifyIdToken`.
- **No server-side auth at all.** No `middleware.ts`, no `app/api/**`, no session cookie, no `firebase-admin` in any app runtime. Every route is a public static shell; all protection is client-side plus Firestore rules.
- **Role gating is a single client-side string compare.** Purely cosmetic.
- Sign-out is a hard `window.location.assign()` to a *different* app (the public site on port 5001).

### Demo credentials are hardcoded in the client bundle

`lib/firebase/demo-auth.ts`, password `BuildProof123!` for all five:
`student@` · `mentor@` · `admin@` · `partner@` · `company@buildtheproof.demo`

### Role vocabulary mismatch

`UserRole` (data) uses `"admin"`. `PortalRole` (`lib/role-apps.ts`, routing) uses `"super-admin"`. The two enums simply diverge; no translation exists anywhere.

---

## 7. Firebase Storage

Two paths only, both defined in `storage.rules`:

| Path | Read | Write | Limit |
|---|---|---|---|
| `proofs/{userId}/{proofId}/{fileName}` | **public** (`if true`) | owner | 25 MB |
| `resumes/{userId}/{fileName}` | owner only | owner | 10 MB |

**No MIME/content-type restriction anywhere.** The proof file input is `multiple` with **no `accept` filter**; only the resume input restricts to `.pdf,.doc,.docx`.

### Live bug to fix, not port

```tsx
// proof-builder/components/portal/portal-pages.tsx:69
const uploaded = await Promise.all(
  pendingFiles.map((file) => uploadProofFile(profile.id, "draft", file))
);
```

`proofId` is the **literal string `"draft"`**, because the upload happens before the proof document is created. Every user's showcase uploads collide in `proofs/{uid}/draft/{fileName}` — the same filename across two different proofs silently overwrites the first.

Additionally, `formatFileSize` stores size as a **display string** (`"6.4 MB"`), not bytes.

---

## 8. Business logic that exists today

All of it is client-side, inside browser transactions. These are the behaviours a server must reproduce.

| Behaviour | Source | Detail |
|---|---|---|
| Slug generation | `slugify()` | `lower → strip non-alphanumeric → collapse to '-'`. **No uniqueness check anywhere.** |
| Proof creation (showcase) | `createShowcaseProof` | writes `status: "Draft"`, `badge: "Pending Verification"`, `views/likes/comments: 0`, `cover: "blue"` |
| Proof creation (training) | `createProofFromProgress` | deterministic id `${enrollmentId}-final`, idempotent via a re-check of `enrollment.proofId` inside a transaction |
| Proof submit | `submitProofForReview` | `updateDoc({ status: "Pending Verification" })` — **no status check**, so a `Verified` proof could be reverted by a crafted call |
| Mentor decision | `decideProofReview` | on approve: proof → `Published`, `badge = sourceFlow === "training" ? "Mentor Verified" : "Verified"`, create certificate, `profiles.proofCount += 1`. Otherwise: `attempts += 1`, `escalated = attempts >= 3` |
| Program approval | `approveProgram` / `rejectProgram` | `writeBatch` cascading `programStatus` to all child batches |
| Enrollment | `enrollInBatch` | transaction: reject duplicate, enforce `enrolledCount + 1 <= capacity`, flip batch to `"Full"` at capacity, increment `programs.enrollments`, create paired `progress` doc |
| Progress rollup | `updateStudentProgress` | clamp 0–100, `progressPercent = round((workshop + assignment) / 2)`, flip enrollment to `Complete` and set `completedAt` at ≥ 100 |
| Batch transfer | `changeStudentBatch` | decrement old, capacity-check and increment new |
| Category selection | `portal-pages.tsx:78` | **the user never chooses a category** — it silently defaults to the first enrolled program's category, else `"programming"` |

### Validation today: effectively none

`formRef.current.reportValidity()` — native browser validation only. Every `Field` defaults to `required`. **No length limits, no URL format validation, no sanitization, no file-type or file-size checks, and no schema library** (no zod, yup, or valibot in any `package.json`). List fields are naive comma-splits.

---

## 9. Dependencies

Every app has an identical dependency set apart from name and port:

```json
"dependencies":    { "firebase": "^12.16.0", "lucide-react": "^0.468.0", "next": "15.5.20",
                     "react": "19.1.1", "react-dom": "19.1.1", "firebase-admin": "^14.2.0" },
"devDependencies": { "@tailwindcss/postcss": "^4.1.0", "@types/node": "^22.10.2",
                     "@types/react": "^19.0.2", "@types/react-dom": "^19.0.2",
                     "eslint": "^8.57.1", "eslint-config-next": "15.5.20", "postcss": "^8.4.49",
                     "tailwindcss": "^4.1.0", "typescript": "^5.7.2", "firebase-tools": "^13.29.1" }
```

Notably absent everywhere: **no HTTP client, no data-fetching library, no form library, no validation library, no date library, no state manager, no test framework.**

`firebase-admin` sits in `dependencies` but is imported only by `scripts/seed-firebase.mjs` — it must not be bundled.

Tailwind v4 is installed but unused: styling is hand-written CSS in `app/globals.css` (248 lines, classes like `.card`, `.badge-success`, `.cover-violet`). No Tailwind utility class appears in any JSX.

A grep for `prisma|express|postgres|drizzle|typeorm|sequelize|knex` across the whole tree matches **only inside `node_modules`** — `pg-protocol` and `express` pulled in transitively by `firebase-tools`. **Not one hit in app source.**

---

## 10. Environment

16 variables, identical in all six apps. Only `.env.example` is tracked; `.env` is gitignored.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` … `_MEASUREMENT_ID` (7) | Firebase client config |
| `NEXT_PUBLIC_FIREBASE_USE_EMULATOR` | `1` in both files |
| `NEXT_PUBLIC_PUBLIC_APP_URL` … `NEXT_PUBLIC_ADMIN_APP_URL` (6) | cross-app link bases, ports 5001–5006 |

Referenced in code but in neither file: `FIRESTORE_EMULATOR_HOST`, `NODE_ENV`, `GOOGLE_APPLICATION_CREDENTIALS`.

Two observations: the storage bucket in `.env` is `dfir-build-7f820.firebasestorage.app` against project id `fir-build-7f820` — a stray leading `d`, almost certainly a typo, unnoticed because `USE_EMULATOR=1` means the real project is never contacted.

---

## 11. Summary — what the migration is actually replacing

| For the Proof Builder module | |
|---|---|
| Firebase surface to replace | 7 collection listeners + 1 document listener + 3 write functions + 2 storage uploads |
| Business logic to port | proof create (×2 shapes), submit, and the mentor decision side effects |
| Genuinely new | server-side auth, authorization, validation, pagination, sorting, uniqueness enforcement |

| For the Company module | |
|---|---|
| Firebase surface to replace | 3 collection listeners + 1 document listener + **1** write function |
| Business logic to port | none — `updateUserProfile` only |
| Genuinely new | **the entire hiring domain.** Company entity, team, verification, opportunities, applications, pipeline — all greenfield |

**Three things must be redesigned rather than ported:**

1. **Realtime.** Every list is `onSnapshot`. Express + Postgres means the UI's implicit live-update behaviour disappears; it becomes refetch-on-navigate unless polling or SSE is added.
2. **Authorization.** 187 lines of Firestore rules become Express middleware and service-layer checks — and three of those rules are security holes that should not survive the port.
3. **Identity.** `profiles` is one polymorphic table for five roles, keyed by the Firebase uid. Company must become a first-class entity with members, not a user row.
