# Data Model

Table-by-table documentation for [`schema.prisma`](schema.prisma). **31 models, 20 enums.** Verified with `prisma validate` against Prisma 5.22.

Enum values and their legal transitions are in [`enums.md`](enums.md). Migration order, raw-SQL indexes and seed data are in [`migrations.md`](migrations.md).

---

## Entity relationship overview

```
                          ┌──────┐
                          │ User │
                          └───┬──┘
       ┌──────────────────────┼──────────────────────┬─────────────────┐
       │ 1:1                  │ 1:N                  │ 1:N             │ 1:N
       ▼                      ▼                      ▼                 ▼
┌───────────────┐        ┌───────┐          ┌───────────────┐   ┌─────────────┐
│BuilderProfile │        │ Proof │          │ CompanyMember │   │ Application │
└───────┬───────┘        └───┬───┘          └───────┬───────┘   └──────┬──────┘
        │ 1:N                │ 1:N                  │ N:1              │ N:1
        ▼                    ▼                      ▼                  ▼
 BuilderSkill          ProofSkill              ┌─────────┐      ┌─────────────┐
 ExperienceEntry       ProofFile ──▶ Storage   │ Company │      │ Opportunity │
 EducationEntry        ProofStatusEvent        └────┬────┘      └──────┬──────┘
 SocialLink            ProofReview                  │ 1:N             │ N:1
                       ProofMetric (1:1)            ▼                 │
                       ProofView                CompanyOffice ────────┘
                       ProofSave                CompanyInvite
                            │                   CompanyVerificationDocument
                            │ N:M via
                            ▼
                     ApplicationProof ──▶ Application

  SkillCategory ──1:N──▶ Skill ──▶ ProofSkill · BuilderSkill · OpportunitySkill
  ProofTemplate ──1:N──▶ Proof
  AuditLog, StorageObject: cross-cutting
```

### Cardinality summary

| Relationship | Cardinality | Delete behaviour |
|---|---|---|
| `User` → `BuilderProfile` | 1 : 0..1 | Cascade |
| `User` → `AuthCredential` | 1 : 0..1 | Cascade |
| `User` → `Proof` (owner) | 1 : N | Cascade |
| `User` → `Proof` (reviewer) | 1 : N | SetNull |
| `Proof` → `ProofFile` | 1 : N | Cascade |
| `Proof` → `ProofStatusEvent` | 1 : N | Cascade |
| `Proof` → `ProofReview` | 1 : N | Cascade |
| `Proof` → `ProofMetric` | 1 : 0..1 | Cascade |
| `Skill` → `ProofSkill` | 1 : N | **Restrict** |
| `Company` → `CompanyMember` | 1 : N | Cascade |
| `Company` → `Opportunity` | 1 : N | Cascade |
| `Opportunity` → `Application` | 1 : N | Cascade |
| `Application` → `ApplicationProof` | 1 : N | Cascade |
| `Proof` → `ApplicationProof` | 1 : N | **Restrict** |
| `StorageObject` → `ProofFile` | 1 : 0..1 | Cascade |

### The two `Restrict` rules, and why

**`Skill` → everything.** Deleting a skill that is in use would silently strip it from proofs, profiles and opportunities. Skills are deactivated (`isActive = false`), never deleted.

**`Proof` → `ApplicationProof`.** A proof attached to a live application cannot be deleted out from under the company evaluating it. In practice this rarely fires — only `DRAFT` proofs are deletable, and a draft cannot be attached — but the constraint makes the guarantee structural rather than incidental.

---

## Conventions applied throughout

| Convention | Rationale |
|---|---|
| `String @id @default(uuid())` on every table | No sequential IDs to enumerate. Generatable client-side for optimistic UI |
| `@@map("snake_case")` on every model | PostgreSQL convention in the database, TypeScript convention in the code |
| `createdAt` / `updatedAt` on every mutable table | `updatedAt` doubles as the optimistic-concurrency token |
| Every timestamp is `DateTime` (`timestamptz`) | Replaces the old model where **every date was a string** in four different formats |
| No nullable booleans | A tri-state boolean is a modelling error |
| Enums for every closed set | Replaces the old `VerificationBadge = string` |
| Counters are never client-writable | See `ProofMetric`, and [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-12 |
| Composite indexes end in `id` | Guarantees a total order, which is what makes cursor pagination stable |

---

# Foundation

## `users`

The person. One row per human, regardless of how many roles or companies they touch.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `email` | text unique | lowercased and trimmed at the schema boundary |
| `emailVerified` | bool | |
| `role` | `PlatformRole` | **never self-modifiable** — stripped from every self-service payload |
| `status` | `UserStatus` | `SUSPENDED` blocks login; `DELETED` is a soft delete |
| `displayName` | text | |
| `lastLoginAt` | timestamptz? | |

**Indexes:** `(role, status)` for admin directories; `(createdAt)` for registration trends.

> **This replaces the old `profiles` collection**, which was a single polymorphic document serving five roles, keyed by the Firebase uid. Splitting `User` from `BuilderProfile` and `Company` is the largest structural change in the migration — see [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-08.

## `auth_credentials`

Separated from `users` so a password hash is never loaded by an ordinary user query, and so alternative auth methods can be added without touching `users`.

`tokenVersion` increments on password change and on forced logout. Every issued refresh token carries the version it was minted at; a mismatch invalidates it instantly, without a bulk delete.

## `refresh_tokens`

Rotating refresh tokens. **Only the SHA-256 hash is stored** — a database leak does not yield usable tokens.

`revokedAt` + `replacedBy` implement reuse detection: presenting a token that has already been rotated means it was stolen, so the entire token family for that user is revoked. This is standard practice and is why refresh tokens are rows rather than stateless JWTs.

## `skill_categories` and `skills`

The taxonomy, admin-managed. Replaces the hard-coded `CategorySlug = "marketing" | "programming" | "finance"` union — see C-06.

`Skill` is unique on `(categoryId, name)`, and `slug` is globally unique. Skills are referenced by ID from `ProofSkill`, `BuilderSkill` and `OpportunitySkill`, which is what makes `Next.js` a single entity rather than the three free-text variants the old comma-split produced.

Neither is ever hard-deleted: `isActive = false` removes a skill from pickers while leaving every historical reference intact.

## `storage_objects`

Every uploaded file. See [`../architecture/file-storage.md`](../architecture/file-storage.md).

Three fields exist specifically to fix defects in the old system:

| Field | Fixes |
|---|---|
| `sizeBytes Int` | the old `size` was a **display string** (`"6.4 MB"`), so no total could be computed and no quota enforced |
| `mimeType` (verified) | the old system had **no MIME restriction at all** — this holds the type confirmed by magic-byte inspection, not the client's claim |
| `originalName` | the filename is shown to users but is **never part of the storage key**, so a hostile filename cannot shape a path |

`status = PENDING` objects are invisible to every read path and are swept after 60 minutes.

## `audit_logs`

Written **in the same transaction as the change it records**, so an audit entry cannot exist for a rolled-back change and a change cannot exist without its entry.

`before` and `after` are `Json`, holding only the fields that changed. `actorId` is `SetNull` on user deletion: the log survives the actor.

---

# Builder Profile

## `builder_profiles`

The Proof Builder persona's public identity. 1:1 with `User`, created on first use rather than at registration — a user who never builds a proof needs no profile.

| Column | Notes |
|---|---|
| `username` | globally unique; **immutable once the builder has a verified proof**, because public proof URLs reference the profile |
| `visibility` | `PUBLIC` / `COMPANY_ONLY` / `PRIVATE` — replaces `allow read: if true`, under which **every profile was world-readable** |
| `showEmail`, `showPhone` | independent opt-ins; contact details are never exposed at `PUBLIC` without them |
| `avatarObjectId`, `resumeObjectId` | soft references to `storage_objects`, deliberately not FK-constrained so replacing a file is a single field write |

**Not on this table:** `proofCount`, `certificateCount`. Both were stored counters in the old model, and both were the reason the Firestore field allowlist existed. Counts are derived by query.

## `builder_skills`, `experience_entries`, `education_entries`, `social_links`

Four child tables replacing four JSON arrays on the old `profiles` document.

`BuilderSkill` is a join to the taxonomy. The other three are ordered by `sortOrder` — the builder controls the display order, and reordering does not rewrite the rows' identities.

`SocialLink` is unique on `(profileId, label)`, so a profile has one "LinkedIn", not five.

---

# Proof

## `proofs`

The core entity.

| Column | Notes |
|---|---|
| `slug` | globally unique. **Frozen at `VERIFIED`** — a verified proof's public URL must never change |
| `title`, `summary`, `description` | required. `summary` is the card/directory line |
| `roleTitle`, `challenge`, `contribution`, `outcome` | the structured narrative that distinguishes a proof from a portfolio item |
| `timelineStart` / `timelineEnd` | real dates. The old model stored `"May-Jun 2026 - 6 weeks"` as free text |
| `tools` | `String[]` — free text by design, see `AD-05` |
| `skillCategoryId` | **required, and chosen by the builder.** The old code silently defaulted it to the first enrolled program's category, else `"programming"` |
| `status` | see [`../workflows/proof-lifecycle.md`](../workflows/proof-lifecycle.md) |
| `reviewerId` | set while `UNDER_REVIEW`, cleared on release or decision. This is the claim lock |
| `submitCount` | informational; how many times this proof entered review |

**Indexes**

| Index | Serves |
|---|---|
| `(ownerId, status, createdAt DESC, id DESC)` | the builder's own list, filtered by status — the single hottest query |
| `(status, submittedAt)` | the reviewer queue, oldest first |
| `(status, verifiedAt DESC, id DESC)` | the public directory; a **partial** version on `status IN ('VERIFIED','FEATURED')` is added in raw SQL |
| `(skillCategoryId, status)` | category-filtered directory |
| `(reviewerId, status)` | "proofs I have claimed" |

### Fields deliberately absent

Every one of these existed in the old `Proof` type and is dropped:

| Dropped | Reason |
|---|---|
| `sourceFlow`, `programId`, `program`, `enrollmentId`, `batchId`, `provider`, `deliveryMode` | program linkage; Programs are out of scope and the v2 lifecycle has no showcase/training split |
| `attempts`, `escalated` | the PRD v1.2 rule `escalated = attempts >= 3`, dropped with the AI path |
| `score` | AI confidence score |
| `badge` | a second, untyped status field parallel to `status`, written in a different place and able to disagree with it — see C-10 |
| `cover` (`"blue"`, `"violet"`) | a CSS class name persisted as data |
| `owner`, `ownerInitials` | denormalized copies of the owner's name; a join replaces them |
| `views`, `likes`, `comments` | freely-writable counters; replaced by `ProofMetric` + `ProofView` + `ProofSave` |

## `proof_skills`

Join to the taxonomy. `onDelete: Restrict` on `Skill` — deleting a skill in use would silently strip it from proofs.

## `proof_files`

One row per evidence item, whether a **file** or a **link**. Unifying them is deliberate: the UI presents one ordered evidence list, so the data should be one ordered list.

| `kind` | Populated | Null |
|---|---|---|
| `FILE` | `objectId` | `url`, `label` |
| `LINK` | `url`, `label` | `objectId` |

A `CHECK` constraint enforces exactly-one-of; see [`migrations.md`](migrations.md) §4.

`objectId` is `@unique`, making the relation to `StorageObject` genuinely 1:1 — the same uploaded object cannot be attached to two proofs.

## `proof_status_events`

**Immutable transition log.** Every status change appends a row inside the same transaction as the change, so the two cannot diverge.

This table is the source of truth; `Proof.status` is a denormalization for query performance. Two things depend on the log:

1. **Restore from `ARCHIVED`** reads the most recent pre-archive event to know where to return to — which is why archive/restore needs no `previousStatus` column.
2. **Audit** — "who submitted this, when, and how many times" is answerable without a separate audit query.

## `proof_reviews`

One row per reviewer **decision**. Never updated.

Answers "who verified this proof, when, and on what grounds" — which is the entire value proposition of the platform. Without it, `VERIFIED` would be an unattributed boolean.

`reason` is required for `REVISION_REQUESTED` and `REJECTED` (enforced in the service). **It is never public** — the builder sees it; the world does not.

`onDelete: Restrict` on the reviewer: a reviewer's account cannot be hard-deleted while their decisions stand.

## `proof_metrics`, `proof_views`, `proof_saves`

Three tables replacing three integers that any signed-in user could set to any value.

- **`ProofView`** is unique on `(proofId, viewerHash, viewedOn)`. A viewer refreshing fifty times in a day produces one row. `viewerHash` is `SHA-256(userId ?? ip + rotating salt)` — **no raw IP is stored**.
- **`ProofSave`** has a composite PK `(proofId, userId)`, so a save is idempotent by construction and the count is derived, never stored.
- **`ProofMetric`** is a 1:1 roll-up updated by atomic server-side increments, so the directory can sort by views without aggregating millions of rows.

`viewedOn` is `@db.Date`, not a timestamp — day granularity is the deduplication window.

## `proof_templates`

Platform-owned reusable formats. `prompts` is `Json`, holding an ordered list of `{ field, prompt, hint }`. Three are seeded: Project Write-up, Case Study, Code Sample.

`Proof.templateId` is `SetNull` — deactivating a template must not orphan proofs created from it.

---

# Company

## `companies`

The organisation, **not** a user. See C-08.

| Column | Notes |
|---|---|
| `slug` | unique; **frozen once the company has ever published an opportunity**, because public listing URLs reference it |
| `legalName` vs `displayName` | verification checks the legal name; the world sees the display name |
| `verificationStatus` | `UNVERIFIED` → `PENDING` → `VERIFIED` / `REJECTED` |
| `isSuspended` | separate from `verificationStatus`, because a suspension is reversible without re-verifying |
| `isCareerPageLive` | third condition for the public career page |

**Suspension is applied as a join predicate, never as a bulk rewrite.** Suspending hides every published opportunity instantly; reinstating restores them with no per-record write. This is what AC-5 and AC-6 in the Company PRD test.

## `company_members`

The join that makes a company an organisation rather than a login.

| Column | Notes |
|---|---|
| `role` | `OWNER` / `ADMIN` / `RECRUITER` / `HIRING_MANAGER` / `VIEWER` |
| `status` | `REMOVED` is a soft delete — history in `ApplicationStageEvent.actorId` must survive |

Unique on `(companyId, userId)`: one membership per person per company. A person may belong to many companies with different roles.

> **PARTIAL INDEX REQUIRED** — exactly one active `OWNER` per company:
> ```sql
> CREATE UNIQUE INDEX company_members_single_owner_idx
>   ON company_members (company_id) WHERE role = 'OWNER' AND status = 'ACTIVE';
> ```
> Ownership transfer promotes and demotes inside one transaction. The index is the backstop that makes two owners **impossible**, not merely unlikely — application-level checking would race.

## `company_invites`

Time-limited, single-use. **Only the token hash is stored**; the plaintext appears once, in the email.

> **PARTIAL INDEX REQUIRED** — at most one pending invite per company per email:
> ```sql
> CREATE UNIQUE INDEX company_invites_pending_idx
>   ON company_invites (company_id, lower(email)) WHERE status = 'PENDING';
> ```
> `lower(email)` because email case must not create a second invitation.

Accepted and revoked invitations are retained as an access-grant audit trail.

## `company_offices`

> **PARTIAL INDEX REQUIRED** — at most one primary office:
> ```sql
> CREATE UNIQUE INDEX company_offices_single_primary_idx
>   ON company_offices (company_id) WHERE is_primary = true;
> ```

`Opportunity.officeId` is `Restrict`: an office referenced by an opportunity cannot be deleted.

## `company_verification_documents`

Private objects, readable only by company admins and platform admins. 1:1 with `StorageObject` via a unique `objectId`.

---

# Opportunity

## `opportunities`

| Column | Notes |
|---|---|
| `slug` | unique **within the company**, not globally — `acme/backend-engineer` and `globex/backend-engineer` coexist |
| `type` | one of ten. Frozen once `PUBLISHED` |
| `workMode` | separate from `type`. An internship can be remote — see `AD-07` |
| `officeId` | required when `workMode` is `ON_SITE` or `HYBRID`; must belong to the same company |
| `compensationMin/Max/Currency/Period` | all-or-nothing; `min ≤ max`, enforced by a `CHECK` |
| `hiringManagerId` | must be a member of the same company. Grants that member resource-scoped pipeline powers |
| `applicationDeadline` | must be in the future at publish |

**Re-publishing a closed opportunity is not supported.** Reopening would corrupt the meaning of `closedAt` and of every application's stage history. The correct action is to duplicate.

Frozen-once-published: `type`, `title`, `slug`. Everything else stays editable so a live posting can be corrected, and every such edit is audited.

## `opportunity_skills`

`isRequired` distinguishes must-have from nice-to-have, which is what makes candidate matching meaningful later.

---

# Application

## `applications`

One builder's candidacy for one opportunity. Unique on `(opportunityId, builderId)` — the constraint, not a pre-check, is what makes double-application impossible under concurrency.

### The three note fields

This is the most security-sensitive part of the schema, so the separation is structural:

| Field | Visible to company | Visible to applicant |
|---|:-:|:-:|
| `internalNote` | ✅ | **❌** |
| `rejectionReason` | ✅ | **❌** |
| `candidateMessage` | ✅ | ✅ |

Three separate columns rather than one column plus an `isPublic` flag. A flag set wrongly leaks an internal note to the candidate; a separate column cannot, because the applicant's mapper does not read it.

`stage` is denormalized from the event log for query performance. A consistency check between `applications.stage` and the latest `application_stage_events.to_stage` is part of the test suite.

`withdrawnAt` removes the application from the pipeline without deleting it — a withdrawn application cannot be moved and is excluded from stage counts.

## `application_stage_events`

Immutable. Every transition writes one row inside the same transaction as the stage change.

A skipped transition (`APPLIED → SHORTLISTED`) is **one row with both endpoints**, not a synthesised chain — the log records what happened, not an idealised path.

`note` is internal, and is required for a backward step and for a rejection.

## `application_proofs`

The seam between the two modules, and the only place they meet.

Stores a **snapshot** — `snapshotTitle`, `snapshotSummary`, `snapshotSlug`, `snapshotVerifiedAt` — alongside the proof's id. The company therefore always sees what was actually submitted, even if the builder later archives or deletes the proof or it is re-verified with different content. The live proof stays linked for the "view full proof" action; the record is stable.

Unique on `(applicationId, proofId)`. `proofId` is a plain id that outlives the proof. `liveProofId` is the foreign key, with `onDelete: SetNull`, so it is null once the builder deletes the proof.

Attachments are frozen after the application leaves `PROOF_REVIEW` — a candidate cannot swap their evidence after a company has evaluated it.

---

## Storage estimates

Assuming 10,000 builders, 50,000 proofs, 500 companies, 5,000 opportunities, 200,000 applications:

| Table | Rows | Approx. size |
|---|---:|---:|
| `users` | 12,000 | 3 MB |
| `proofs` | 50,000 | 60 MB |
| `proof_files` | 150,000 | 25 MB |
| `proof_status_events` | 250,000 | 30 MB |
| `proof_views` | 5,000,000 | 500 MB |
| `applications` | 200,000 | 50 MB |
| `application_stage_events` | 800,000 | 90 MB |
| `audit_logs` | 2,000,000 | 600 MB |
| **Total (with indexes)** | | **~2.5 GB** |

`proof_views` and `audit_logs` dominate. Both are append-only, time-ordered, and never joined in a hot path — they are the natural first candidates for monthly range partitioning if growth demands it. Nothing else in the schema needs partitioning at this scale.
