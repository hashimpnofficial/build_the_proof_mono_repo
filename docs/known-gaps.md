# Known Gaps

What this specification deliberately leaves unresolved, and the security holes inherited from the old Firestore rules that are **not** ported. Distinct from [`assumptions-and-decisions.md`](assumptions-and-decisions.md): those are choices made *within* scope; these are things left *outside* scope, on purpose, with the reasoning for why.

> **Status (2026-11-03): parts of this page are out of date.** It was written before several modules were built. Now built, despite the lists below: challenges (create, join, submit, judge, winners, badges), talent search and saved talent, interview scheduling, in-app notifications with preferences and an email outbox (so G-07 is resolved for these apps), and two-step verification. Still true: email verification is modelled but not enforced (G-02), there is no admin audit-log viewer (G-06), and there are no Mentor, Partner or Super Admin apps, billing, certificates or programs. For the current coverage against the product spec see the matrix in [`qa/production-test-findings-2026-11-03.md`](qa/production-test-findings-2026-11-03.md).

---

## Deliberately deferred features

### G-01 — No realtime updates

Every list in the old six apps updated live via Firestore `onSnapshot`. This specification is request/response only — a proof's status change, a new application, a pipeline stage move, none of it appears in another open tab without a manual refresh or navigation.

**Why deferred, not solved:** building SSE/websocket infrastructure for two modules with no stated requirement for it would be scope creep. The API is shaped so it can be added later without a redesign — see [`analysis/04-conflicts.md`](analysis/04-conflicts.md) C-11 — but it is not built here.

**Impact:** most acute in the review queue (a mentor's dashboard doesn't refresh when a new proof is submitted) and the pipeline board (a recruiter doesn't see a colleague's stage change without reloading).

---

### G-02 — Email verification is modeled but not enforced

`User.emailVerified` exists as a column, but no endpoint sets it and no business rule checks it. Registration doesn't send a verification email; nothing is gated on this flag.

**Why deferred:** neither module's requirements (`PB-*`/`CO-*`) mention email verification as a gate on any action. The column exists so that adding it later is a service change, not a migration.

**Impact:** an unverified email address can fully use the platform. If email verification becomes a requirement, the schema doesn't need to change — only the auth service and a few gate checks.

---

### G-03 — Resume sharing on application is not built

A company evaluating an application can see the applicant's attached proofs, but never their resume — not even in the context of actively reviewing their candidacy. See [`assumptions-and-decisions.md`](assumptions-and-decisions.md) AD-15.

**Why deferred:** this would need a real consent mechanism (does the applicant opt in per-application? platform-wide? is it visible before or only after a certain pipeline stage?) that v2 doesn't specify. Building it without that specification would mean inventing product behavior, not implementing documented requirements.

**Impact:** if a company wants a resume, they must ask the candidate directly outside the platform. This is the conservative default, not a limitation anyone has to route around insecurely — the resume endpoint's authorization is airtight, it's just that nothing grants a company access.

---

### G-04 — MFA is not built

No multi-factor authentication anywhere in the auth design.

**Why deferred:** not requested by either module's requirements, and MFA is properly an account-security feature spanning the whole platform (including the four out-of-scope apps), not something that belongs to Proof Builder or Company Management specifically.

**Impact:** account takeover risk is mitigated by argon2id hashing, rate-limited login, and refresh-token rotation with reuse detection — but a compromised password alone is sufficient to log in.

---

### G-05 — Industry enum is fixed, not admin-editable

`Industry` is a 15-value database enum, not a table.

**Why deferred:** the list is stable and small, used only for filtering and display, with no stated requirement for admin management. Contrast `SkillCategory`/`Skill`, which v2 explicitly places under Super Admin > Platform Settings and which therefore graduated to a table (AD-12).

**Impact:** adding a 16th industry requires a migration, not an admin action. If this becomes a real pain point, the fix is small — the same table-based pattern already exists to copy from.

---

### G-06 — No admin audit-log viewer beyond a minimal read endpoint

Ticket `006` builds the write path (every state change is audited, in-transaction) and a bare `GET /audit-logs?entityType=&entityId=`. There is no filterable, searchable admin UI for browsing the log — v2 places a full *Audit Timeline* under Super Admin > Moderation & Compliance, which is out of scope for these two modules.

**Why deferred:** the *data* is fully captured (every privileged action is recorded, correctly, in-transaction) — what's missing is the presentation layer, which belongs to the Super Admin module.

**Impact:** none for these two modules' correctness or security. An admin needing to investigate an incident today would query the table directly rather than through a UI.

---

### G-07 — Notifications have no replacement

`markNotificationsRead()` existed in the old client with no equivalent built here — notifications are out of scope for both modules per the original requirements extraction.

**Why deferred:** notifications are a Shared Platform Service in v2 ("Unified Notifications" — one delivery engine used by all five dashboards), explicitly not owned by any single module, including these two.

**Impact:** ticket `302` flags this explicitly rather than silently dropping the feature — see the ticket's backend tasks. The frontend notifications UI either needs to be stripped or pointed at a future Notification Service; leaving it pointed at nothing is not acceptable and is called out as a decision point for whoever executes `302`.

---

## Security holes inherited from the old system — deliberately NOT ported

These existed in `firestore.rules` only because Firestore cannot run server-side logic. They are documented here so no future maintainer mistakes their absence for an oversight.

| Old hole | What it allowed | Why it's gone |
|---|---|---|
| `proofs`: any signed-in user could update `['likes']` on a published proof | setting any proof's like count to any value, unlimited times | replaced by `ProofSave` — one row per `(proofId, userId)`, count derived, never stored as a writable field. See BR-32/BR-34 |
| `programs`: any signed-in user could update `['enrollments','updatedAt']` | inflating any program's enrollment count | out of scope (Programs module); the *pattern* — any client-writable counter — is banned platform-wide in this design, so it cannot reappear when Programs is eventually built against this backend |
| `batches`: any signed-in user could update `['enrolledCount','status']` | filling or closing any batch | same as above |
| `notifications`: `allow create: if isSignedIn()` | sending a notification to anyone | out of scope; when a Notification Service is built, it must be server-emitted only, never client-created |
| `proofs` read: bare `isMentor()` | every mentor reading every proof, including other builders' unrelated drafts | replaced by BR-31 — a mentor reads `SUBMITTED` proofs and proofs they've personally claimed, nothing else |

**The pattern to watch for in future modules built on this backend:** any time a "just let the client update this one field" shortcut looks tempting (the way the counter fields above did in Firestore), the answer is a purpose-built, authorized, server-computed endpoint instead. This isn't a one-time fix; it's a standing design discipline stated explicitly in [`business-rules.md`](business-rules.md) BR-101 and [`architecture/authorization.md`](architecture/authorization.md) §8.

---

## Data-migration gaps (ticket `303`)

### G-08 — `proofs/{uid}/draft/` files cannot be reliably attributed

The old upload bug (`proofId = "draft"` at upload time) means every draft upload a user ever made shares one storage folder, with no record of which upload belonged to which proof.

**Why unresolved:** no reliable automatic attribution exists — guessing would silently attach one builder's evidence to the wrong proof, which is worse than not migrating it at all.

**Resolution path:** these files are listed in `migration-report.json` for manual review, not auto-imported. See [`database/migrations.md`](database/migrations.md) §6.6.

### G-09 — `proof.timeline` free text is not machine-parseable

Old values like `"May-Jun 2026 - 6 weeks"` have no reliable structured reading.

**Resolution path:** carried into the migrated proof's description as a line of text, flagged in the report for manual entry into `timelineStart`/`timelineEnd` if desired. Not inferred or guessed. See [`database/migrations.md`](database/migrations.md) §6.2.

### G-10 — Unmatched skills are not auto-created during migration

Free-text skills with no taxonomy match (above an 0.8 trigram similarity threshold) are reported, not created.

**Why:** auto-creating them would immediately refill the taxonomy with the exact fragmentation problem (`Next.js`/`NextJS`/`next js`) it was built to solve. An admin reviewing the report and deciding "this is a genuine new skill" vs. "this is a duplicate/typo of an existing one" is a judgment call worth a human, not a script.

---

## Explicitly out of scope — not gaps, boundaries

These are not omissions to eventually fill; they are the stated module boundaries from the requirements extraction and PRDs, restated here for completeness so this document is a single place to check "is X handled."

- Programs, Workshops, Assignments, Batches, Enrollments (Programs module)
- Challenges, Leaderboards, Achievements, Badges (Challenges/gamification modules)
- Certificates, Career Passport (Certificate Service)
- Identity/education Verification (shared Verification Engine — distinct from proof verification, which *is* in scope)
- Talent Search, Saved Candidates, Smart Filters (Universal Search service)
- Interview scheduling, Offer letter generation (their own future modules — only the pipeline *stages* `INTERVIEW`/`OFFER` exist here)
- Campus Hiring, Company Challenges (depend on the Partner and Challenges modules respectively)
- Hiring/Company/Proof Analytics beyond what's specified (Analytics Platform — per-stage counts and basic proof metrics are in scope; trend analysis, funnels, ROI are not)
- Billing & Subscription (Billing module)
- Comments, Likes-as-social-feature, Following (Community module — the old `comments`/`likes` counters are dropped entirely, not carried forward as a smaller feature)

See [`prd/proof-builder.md`](prd/proof-builder.md) §14 and [`prd/company.md`](prd/company.md) §11 for the full "out of scope, and why" tables per module.
