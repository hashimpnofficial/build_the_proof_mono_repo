# Gap Analysis

For every requirement in [`02-requirements-extracted.md`](02-requirements-extracted.md): what exists today, what is missing, and which ticket closes it.

**Status legend**

| Status | Meaning |
|---|---|
| 🔴 **Missing** | Nothing exists. Fully greenfield. |
| 🟠 **Partial** | Something exists but does not satisfy the requirement — usually client-only, unvalidated, or unenforced. |
| 🟡 **Reusable** | Existing code or a data shape can be carried forward with modification. |
| ⚫ **Obsolete** | Existing code implements a superseded model and must be deleted, not migrated. |

---

## Proof Builder

| ID | Requirement | Status | What exists today | Gap | Ticket |
|---|---|---|---|---|---|
| PB-01 | Create proof | 🟠 Partial | `createShowcaseProof()` and `createProofFromProgress()` in `lib/firebase/data.ts`; a real create form | Client-side only. **The user never picks a category** — it silently defaults to the first enrolled program's category, else `"programming"`. No validation beyond `reportValidity()`. Slug generated client-side with **no uniqueness check**. | `200` |
| PB-02 | Attach evidence files | 🟠 Partial | `uploadProofFile()` → `proofs/{ownerId}/{proofId}/{fileName}`; `proof.files[]` embedded array | **Live bug:** `proofId` is the literal string `"draft"` at upload time, so all of a user's uploads collide in one folder and same-named files overwrite each other. `size` stored as a display string (`"6.4 MB"`) not bytes. **No MIME check, no client size check** — 25 MB is enforced only in `storage.rules`. | `004`, `201` |
| PB-03 | Attach evidence links | 🟠 Partial | `proof.links?: string[]`, populated by a naive comma-split | No URL validation, no per-link label or type, no distinction from files in the UI model | `201` |
| PB-04 | Edit draft proof | 🟠 Partial | Firestore rule: owner may update while `status != 'Published'` | No server enforcement of *which* states are editable; the rule's single guard is `Published`, so a `Verified` proof is freely editable | `200`, `202` |
| PB-05 | Delete draft proof | 🟡 Reusable | Firestore rule allows owner delete only when `status == 'Draft'` — the correct rule | **No delete UI exists at all.** Rule is correct; endpoint is missing | `200` |
| PB-06 | Submit for review | 🟠 Partial | `submitProofForReview(proofId)` | **Does no status check whatsoever** — a crafted call can revert a `Verified` proof to `Pending Verification`. No completeness gate. | `202` |
| PB-07 | Reviewer claims proof | 🔴 Missing | `ProofStatus` declares `"Under Review"` but **nothing ever writes it** | No claim concept, no single-holder guarantee, no reviewer assignment | `203` |
| PB-08 | Reviewer decision | 🟠 Partial | `decideProofReview()` in the **mentor** app writes `Published` / `Changes Requested` / `Rejected`, creates a certificate, and bumps `profiles.proofCount` | Lives in the mentor repo, which is out of scope for the port; encodes the superseded `attempts >= 3` AI-escalation rule; writes `badge` as a second, uncoordinated status field | `203` |
| PB-09 | Resubmit after revision | 🟠 Partial | `submitProofForReview()` is reused; UI shows "Resubmit for review" when status is `Changes Requested` or `Rejected` | Allows resubmit from `Rejected`, which the v2 lifecycle does not; no cycle counter | `202` |
| PB-10 | Feature / unfeature | 🔴 Missing | Nothing | v2's *Featured Proofs* page has no backing field or endpoint | `204` |
| PB-11 | Archive / restore | 🔴 Missing | Nothing | v2's *Archived Proofs* page has no backing field or endpoint | `204` |
| PB-12 | Proof list, filter, sort, paginate | 🟠 Partial | `onSnapshot` on `where("ownerId","==",uid)`, then a **redundant** in-memory re-filter | **No `orderBy`, no `limit`, no cursor anywhere in the codebase.** Sorting and pagination are entirely new. | `206` |
| PB-13 | Status-scoped views | 🟠 Partial | A filter dropdown offering `All / Draft / Under Review / Changes Requested / Published` | **`Pending Verification`, `Verified` and `Rejected` are unreachable filters** — a just-submitted proof vanishes from every non-`All` view. Filter values do not match the status enum. | `206` |
| PB-14 | Proof templates | 🔴 Missing | Nothing | Named in v2 and in the Detailed PDF (project write-up, case study, code sample). No model, no data | `205` |
| PB-15 | Proof analytics | 🟠 Partial | `views`, `likes`, `comments` are plain integers on the proof document | **Firestore rule 6 lets any signed-in user increment `likes` on any published proof.** No view recording, no saves, no verification-rate computation, no time series | `208` |
| PB-16 | Public proof page & directory | 🟡 Reusable | The `public` app renders `/proofs/[slug]`; Firestore rule gates read on `status == 'Published'` | The gating concept is right and carries over as `VERIFIED`/`FEATURED`. No directory filtering, no pagination, no server-side visibility projection | `207` |
| PB-17 | Builder profile | 🟡 Reusable | `profiles` documents with `headline`, `bio`, `location`, `skills[]`, `education[]`, `experience[]`, `socialLinks[]`; `updateUserProfile()` writes 6 fields | The **field allowlist in `firestore.rules` is the correct model and must be ported** (it is what prevents self-promotion). But the endpoint writes only 6 of the 16 allowed fields; skills are free strings, not taxonomy references | `210` |
| PB-18 | Resume upload | 🟡 Reusable | `uploadResume()` → `resumes/{uid}/{fileName}`, owner-only read, 10 MB | Correct shape. Needs MIME enforcement (`.pdf/.doc/.docx` is a client hint only) and a real access check on download | `212` |
| PB-19 | Privacy & profile strength | 🔴 Missing | Nothing. `profiles` has `allow read: if true` — **everything is world-readable** | No visibility field, no company-only tier, no completeness scoring | `211` |

### Obsolete in the Proof Builder domain — delete, do not migrate

| Artefact | Why |
|---|---|
| `Proof.sourceFlow`, `programId`, `program`, `enrollmentId`, `batchId`, `provider`, `deliveryMode` | Program linkage. Programs are out of scope; the v2 lifecycle has no showcase/training split |
| `Proof.attempts`, `Proof.escalated` | The PRD v1.2 AI-escalation rule (`escalated = attempts >= 3`), dropped with the AI path |
| `Proof.score` | AI confidence score, dropped with the AI path |
| `Proof.badge` (`VerificationBadge = string`) | A second, untyped, uncoordinated status field parallel to `status`. Replaced by `status` alone |
| `Proof.cover` (`"blue"`, `"violet"`, …) | A CSS class name persisted as data. Presentation, not domain |
| `Proof.ownerInitials`, `Proof.owner` | Denormalized copies of the owner's name; a join replaces them |
| `ProofStatus` values `"Pending Verification"`, `"Changes Requested"`, `"Published"` | Renamed to `SUBMITTED`, `REVISION_REQUESTED`, and folded into `VERIFIED` respectively |
| `createProofFromProgress()` | Program-derived proof creation |
| `Review` type's `sla`, `reportStatus`, `escalated` fields | SLA and AI-report machinery from PRD v1.2 |

---

## Company Management

| ID | Requirement | Status | What exists today | Gap | Ticket |
|---|---|---|---|---|---|
| CO-01 | Create company | 🔴 Missing | A company is a `profiles` row with `role: "company"` | No `Company` entity, no `companies` collection, no separation of user from organisation | `100` |
| CO-02 | Company details | 🟠 Partial | `profiles` carries `name`, `headline`, `bio`, `location`, `website` | No industry, no size band, no founded year, no legal-vs-display name. Fields are shared with the person schema | `101` |
| CO-03 | Slug & career page | 🟠 Partial | `profiles.username` (e.g. `orbit-commerce`) | No uniqueness enforcement, no career-page concept, no publish flag | `100`, `101` |
| CO-04 | Branding | 🔴 Missing | Nothing — no logo field, no colours | Named in v2. `mock-data-plan.md` describes a `logo` field that was never implemented | `101` |
| CO-05 | Offices | 🔴 Missing | Nothing | | `102` |
| CO-06 | Team members | 🔴 Missing | Nothing | The single `profiles` row *is* the company; there is no membership concept | `103` |
| CO-07 | Invite member | 🔴 Missing | Nothing. Accounts exist only because the seed script calls `auth.createUser()` | No signup flow at all in any app | `001`, `103` |
| CO-08 | Accept / revoke invite | 🔴 Missing | Nothing | | `103` |
| CO-09 | Member roles incl. Recruiter | 🔴 Missing | Nothing. **`firestore.rules` has no `company` branch at all** — a company account has ordinary-user permissions | Entire company-scoped authorization layer | `002`, `104` |
| CO-10 | Remove member / transfer ownership | 🔴 Missing | Nothing | | `103` |
| CO-11 | Submit verification | 🔴 Missing | Nothing | v2's *Verification* page has no backing state | `105` |
| CO-12 | Admin approve / reject | 🔴 Missing | Nothing for companies. The **program** approval flow (`approveProgram` / `rejectProgram`) is a usable pattern | Reuse the shape: status + reviewer + reason + cascade | `105` |
| CO-13 | Suspend / reinstate | 🔴 Missing | `badgeClass()` handles a `"Suspended"` string that appears in **no type** | | `105`, `106` |
| CO-14 | Admin company directory | 🔴 Missing | The admin app has a *Users* page only | | `106` |
| CO-15 | Create opportunity | 🔴 Missing | Nothing | | `110` |
| CO-16 | Ten role types | 🔴 Missing | Nothing | The ten values are enumerated verbatim in v2 and become an enum | `110` |
| CO-17 | Opportunity fields | 🔴 Missing | Nothing | | `110` |
| CO-18 | Publish | 🔴 Missing | Nothing. The **program** publish gate (`status != 'Published'` blocks owner edits) is a usable pattern | | `111` |
| CO-19 | Close | 🔴 Missing | Nothing | | `111` |
| CO-20 | Archive / restore | 🔴 Missing | Nothing | | `111` |
| CO-21 | One filterable list | 🔴 Missing | Nothing | v2 explicitly collapses nine type pages into one filter — build it that way from the start | `112` |
| CO-22 | Public opportunity listing | 🔴 Missing | Nothing | | `112` |
| CO-23 | Builder applies | 🔴 Missing | Nothing | | `120` |
| CO-24 | Attach proof to application | 🔴 Missing | Nothing | This is the seam between the two modules | `120`, `300` |
| CO-25 | Nine-stage pipeline | 🔴 Missing | Nothing | Stage names are verbatim from v2 | `121` |
| CO-26 | Company-side application views | 🔴 Missing | Nothing | | `122` |
| CO-27 | Builder-side application mirror | 🔴 Missing | Nothing | | `123` |

### The one thing that is reusable in the Company app

`CandidateSearch`'s filter predicate is a correct *description* of what search should do — name, headline, and skill substring match. It is implemented over a full client-side download of the `profiles` collection, so the logic moves server-side, but the intent carries over. **Talent search itself is out of scope**; this is noted only so it is not mistaken for a gap.

---

## Cross-cutting

| ID | Requirement | Status | Gap | Ticket |
|---|---|---|---|---|
| X-01 | Identity | 🔴 Missing | No signup, no password reset, no server-side session. Firebase Auth is being removed. **Demo credentials are hardcoded in the client bundle.** | `001` |
| X-02 | Roles & enforcement | 🟠 Partial | Role lives on `profiles.role`, resolved by a `get()` per rule evaluation. Enforcement is a **client-side string compare**, cosmetic only. **`admin` (data) vs `super-admin` (routing) vocabularies diverge** with no translation | `002` |
| X-03 | Validation & errors | 🔴 Missing | No schema library in any `package.json`. Validation is `reportValidity()`. Errors surface as raw strings | `003` |
| X-04 | Object storage | 🟠 Partial | Two Firebase Storage paths with size limits and **no MIME restriction**. Proof evidence is `allow read: if true` — fully public | `004` |
| X-05 | Skill taxonomy | 🟠 Partial | A `categories` collection with a `skills: string[]` array exists and is seeded — but the proof-builder app **never queries it**. Skills on proofs and profiles are free strings | `005` |
| X-06 | Audit log | 🔴 Missing | Nothing. v2 places an *Audit Timeline* under Super Admin | `006` |

---

## Redundant code found

| Finding | Detail |
|---|---|
| `lib/firebase/data.ts` duplicated six ways | 368–472 lines per app, divergent. The proof-builder copy exports 16 functions of which **8 are dead in that app** (`createMentorProgram`, `approveProgram`, `rejectProgram`, `enrollInBatch`, `updateStudentProgress`, `changeStudentBatch`, and two more) — copied wholesale from the mentor/admin portals |
| `components/portal/shared.tsx` | 17 exports; the company app uses **5**, the proof-builder app leaves 6 unused |
| Duplicate auth subscriptions | `PortalShell` calls `useAuthProfile()` independently of `PortalPage`, so **two `onAuthStateChanged` listeners and two profile snapshots run on every page** |
| `AppData.categories` and `AppData.reviews` | Declared in the proof-builder aggregate but have **no listener** — permanently empty |
| `Earning` / `RevenueStatus` | Full TypeScript types with **no collection, no seed data, and no rules**. UI-mock-only |
| Triplicated program provider | `provider`, `mentorName`, and `mentor` are three copies of the same string |
| `Unknown()` in the company app | Exported as the "page not available" state, **never imported** — so `/company/<unknown>` silently renders the dashboard instead of 404-ing |
| `ProofCard` / `ProgramCard` links | Use relative `/proofs/${slug}` rather than `publicAppHref()` — **broken links** from any port other than 5001 |
| Tailwind v4 | Installed in all six apps; **zero Tailwind utility classes** appear in any JSX |
| `firebase-admin` | In `dependencies` in all six apps; imported only by a Node script. Must not be bundled |

---

## Traceability matrix — requirement → ticket

Every requirement is closed by at least one ticket, and every ticket closes at least one requirement.

| Ticket | Closes |
|---|---|
| `000` backend bootstrap | *(enabling — no requirement)* |
| `001` auth & identity | X-01, CO-07 |
| `002` RBAC | X-02, CO-09 |
| `003` validation & errors | X-03 |
| `004` file storage | X-04, PB-02 |
| `005` skill taxonomy | X-05 |
| `006` audit log | X-06 |
| `100` company entity | CO-01, CO-03 |
| `101` profile & branding | CO-02, CO-03, CO-04 |
| `102` offices | CO-05 |
| `103` members & invites | CO-06, CO-07, CO-08, CO-10 |
| `104` recruiter permissions | CO-09 |
| `105` verification | CO-11, CO-12, CO-13 |
| `106` admin directory | CO-13, CO-14 |
| `110` opportunity CRUD | CO-15, CO-16, CO-17 |
| `111` opportunity lifecycle | CO-18, CO-19, CO-20 |
| `112` opportunity listing | CO-21, CO-22 |
| `120` application create | CO-23, CO-24 |
| `121` pipeline | CO-25 |
| `122` company application views | CO-26 |
| `123` builder application mirror | CO-27 |
| `200` proof CRUD | PB-01, PB-04, PB-05 |
| `201` evidence files & links | PB-02, PB-03 |
| `202` submit gate | PB-06, PB-09 |
| `203` review transitions | PB-07, PB-08 |
| `204` featured & archived | PB-10, PB-11 |
| `205` templates | PB-14 |
| `206` listing & filters | PB-12, PB-13 |
| `207` public directory | PB-16 |
| `208` analytics | PB-15 |
| `210` builder profile | PB-17 |
| `211` public portfolio & privacy | PB-19 |
| `212` resume | PB-18 |
| `300` proof attachment rules | CO-24 |
| `302` Firebase decommission | *(cleanup — no requirement)* |
| `303` data migration | *(cleanup — no requirement)* |

**46 module requirements + 6 cross-cutting → 36 tickets. No orphans in either direction.**
