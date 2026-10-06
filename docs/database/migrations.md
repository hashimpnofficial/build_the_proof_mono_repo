# Migrations

Migration order, raw-SQL objects Prisma cannot express, seed data, and the Firestore backfill.

---

## 1. Prerequisites

```bash
# PostgreSQL 15+
createdb build_the_proof

# extensions (run once, as superuser)
psql build_the_proof -c 'CREATE EXTENSION IF NOT EXISTS "pg_trgm";'
psql build_the_proof -c 'CREATE EXTENSION IF NOT EXISTS "btree_gin";'
```

`pg_trgm` backs the substring search on names, titles and skills — replacing the client-side `.includes()` filter that ran over a full download of the `profiles` collection. `btree_gin` allows a GIN index to combine a scalar column with an array column in one index.

---

## 2. Migration order

Each migration is generated with `prisma migrate dev --name <name>` and then **hand-edited** to add the raw SQL in §4. Order matters: foreign keys must land after their targets.

| # | Name | Creates | Ticket |
|---:|---|---|---|
| 01 | `init_foundation` | `users`, `auth_credentials`, `refresh_tokens`, and enums `PlatformRole`, `UserStatus` | `001` |
| 02 | `skill_taxonomy` | `skill_categories`, `skills` | `005` |
| 03 | `storage_objects` | `storage_objects` + `StoragePurpose`, `StorageStatus` | `004` |
| 04 | `audit_log` | `audit_logs` | `006` |
| 05 | `builder_profile` | `builder_profiles`, `builder_skills`, `experience_entries`, `education_entries`, `social_links`, `ProfileVisibility` | `210` |
| 06 | `proof_core` | `proofs`, `proof_skills`, `ProofStatus` | `200` |
| 07 | `proof_evidence` | `proof_files`, `ProofFileKind` | `201` |
| 08 | `proof_lifecycle` | `proof_status_events`, `proof_reviews`, `ReviewDecision` | `202`, `203` |
| 09 | `proof_templates` | `proof_templates` + `proofs.template_id` | `205` |
| 10 | `proof_metrics` | `proof_metrics`, `proof_views`, `proof_saves` | `208` |
| 11 | `company_core` | `companies` + `VerificationStatus`, `CompanySizeBand`, `Industry` | `100` |
| 12 | `company_offices` | `company_offices` | `102` |
| 13 | `company_team` | `company_members`, `company_invites`, `CompanyRole`, `MemberStatus`, `InviteStatus` | `103` |
| 14 | `company_verification` | `company_verification_documents` | `105` |
| 15 | `opportunity_core` | `opportunities`, `opportunity_skills` + 5 enums | `110` |
| 16 | `application_core` | `applications`, `application_stage_events`, `ApplicationStage` | `120`, `121` |
| 17 | `application_proofs` | `application_proofs` | `120`, `300` |
| 18 | `constraints_and_indexes` | **all raw SQL from §4** | `303` |

Migration 18 is deliberately last and separate. Partial indexes and check constraints fail against data that violates them, so they land after the backfill has been validated — and a failure there points at bad data rather than at a broken schema.

---

## 3. Commands

```bash
npx prisma migrate dev --name init_foundation   # development: generate + apply
npx prisma migrate deploy                       # production: apply only, never generates
npx prisma migrate status                       # drift check — runs in CI
npx prisma generate                             # regenerate the client
npx prisma db seed                              # seed data (§5)
```

`prisma migrate dev` is **never** run against production. CI runs `prisma migrate status` and fails on drift.

---

## 4. Raw SQL Prisma cannot express

Added by hand to migration 18. Every one of these enforces an invariant that application code would otherwise have to check-then-act, which races under concurrency.

### 4.1 Partial unique indexes

```sql
-- Exactly one active OWNER per company.
-- The backstop for ownership transfer: two owners become impossible,
-- not merely unlikely.
CREATE UNIQUE INDEX company_members_single_owner_idx
  ON company_members (company_id)
  WHERE role = 'OWNER' AND status = 'ACTIVE';

-- At most one PENDING invitation per (company, email).
-- lower(email) so case cannot produce a second invitation.
CREATE UNIQUE INDEX company_invites_pending_idx
  ON company_invites (company_id, lower(email))
  WHERE status = 'PENDING';

-- At most one primary office per company.
CREATE UNIQUE INDEX company_offices_single_primary_idx
  ON company_offices (company_id)
  WHERE is_primary = true;
```

### 4.2 Partial indexes for the public read paths

The public directory and listing are the highest-traffic queries and touch a small minority of rows. A partial index is a fraction of the size of the full one and keeps the hot set in memory.

```sql
CREATE INDEX proofs_public_idx
  ON proofs (verified_at DESC, id DESC)
  WHERE status IN ('VERIFIED', 'FEATURED');

CREATE INDEX opportunities_public_idx
  ON opportunities (published_at DESC, id DESC)
  WHERE status = 'PUBLISHED';

-- Reviewer queue: unclaimed submissions, oldest first.
CREATE INDEX proofs_review_queue_idx
  ON proofs (submitted_at ASC)
  WHERE status = 'SUBMITTED';

-- Orphan-upload sweep.
CREATE INDEX storage_objects_pending_idx
  ON storage_objects (created_at)
  WHERE status = 'PENDING';

-- Active pipeline only; terminal and withdrawn applications are excluded.
CREATE INDEX applications_active_idx
  ON applications (opportunity_id, stage)
  WHERE stage NOT IN ('HIRED', 'REJECTED') AND withdrawn_at IS NULL;
```

### 4.3 Check constraints

```sql
-- A proof_files row is a FILE or a LINK, never both, never neither.
ALTER TABLE proof_files ADD CONSTRAINT proof_files_kind_shape CHECK (
  (kind = 'FILE' AND object_id IS NOT NULL AND url IS NULL) OR
  (kind = 'LINK' AND url IS NOT NULL AND object_id IS NULL)
);

-- Compensation is all-or-nothing, and ordered.
ALTER TABLE opportunities ADD CONSTRAINT opportunities_compensation_shape CHECK (
  (compensation_min IS NULL AND compensation_max IS NULL) OR
  (compensation_min IS NOT NULL AND compensation_max IS NOT NULL
     AND compensation_currency IS NOT NULL
     AND compensation_period IS NOT NULL
     AND compensation_min <= compensation_max)
);

-- An on-site or hybrid opportunity must name an office once published.
ALTER TABLE opportunities ADD CONSTRAINT opportunities_office_required CHECK (
  status = 'DRAFT' OR work_mode = 'REMOTE' OR office_id IS NOT NULL
);

ALTER TABLE opportunities ADD CONSTRAINT opportunities_headcount_positive
  CHECK (headcount >= 1);

-- Date sanity.
ALTER TABLE experience_entries ADD CONSTRAINT experience_dates_ordered
  CHECK (end_date IS NULL OR end_date >= start_date);
ALTER TABLE education_entries ADD CONSTRAINT education_dates_ordered
  CHECK (end_date IS NULL OR end_date >= start_date);
ALTER TABLE proofs ADD CONSTRAINT proof_timeline_ordered
  CHECK (timeline_end IS NULL OR timeline_start IS NULL OR timeline_end >= timeline_start);

-- Counters can never go negative, whatever a bug does.
ALTER TABLE proof_metrics ADD CONSTRAINT proof_metrics_non_negative
  CHECK (view_count >= 0 AND save_count >= 0);

-- A verified proof must record when.
ALTER TABLE proofs ADD CONSTRAINT proof_verified_at_present CHECK (
  status NOT IN ('VERIFIED', 'FEATURED') OR verified_at IS NOT NULL
);

-- Verification documents belong to a company that has one.
ALTER TABLE companies ADD CONSTRAINT company_verified_at_present CHECK (
  verification_status <> 'VERIFIED' OR verified_at IS NOT NULL
);
```

`proof_verified_at_present` is worth noting: it makes an entire class of bug — a proof marked verified with no verification timestamp, which is what the old uncoordinated `status`/`badge` pair produced routinely — representationally impossible.

### 4.4 Trigram indexes for search

```sql
CREATE INDEX proofs_title_trgm_idx
  ON proofs USING gin (title gin_trgm_ops);

CREATE INDEX skills_name_trgm_idx
  ON skills USING gin (name gin_trgm_ops);

CREATE INDEX builder_profiles_search_trgm_idx
  ON builder_profiles USING gin ((coalesce(headline,'') || ' ' || coalesce(bio,'')) gin_trgm_ops);

CREATE INDEX companies_display_name_trgm_idx
  ON companies USING gin (display_name gin_trgm_ops);

CREATE INDEX opportunities_title_trgm_idx
  ON opportunities USING gin (title gin_trgm_ops);
```

Trigram, not `tsvector`, because the queries are substring and typo-tolerant ("react" matching "React.js", "reactjs") rather than linguistic. Full-text search is a Universal Search concern and out of scope.

### 4.5 Case-insensitive uniqueness

```sql
-- Prisma's @unique is case-sensitive; these identifiers must not be.
CREATE UNIQUE INDEX users_email_lower_idx           ON users (lower(email));
CREATE UNIQUE INDEX builder_profiles_username_lower_idx ON builder_profiles (lower(username));
```

The application also lowercases both at the schema boundary. The index is the guarantee; the application code is the good manners.

---

## 5. Seed data

`prisma/seed.ts`. Idempotent — every write is an `upsert` keyed on the natural key, so re-running is safe.

### 5.1 Skill categories and skills

The three categories hard-coded as a TypeScript union in the old model become **rows**, per C-06.

| Category | Slug | Seeded skills |
|---|---|---|
| Marketing | `marketing` | Campaign Strategy, SEO, Content Marketing, Analytics, Paid Media, Copywriting, Lifecycle Marketing |
| Programming | `programming` | TypeScript, React, Next.js, Node.js, APIs, Testing, Data Structures, SQL |
| Finance | `finance` | Financial Modeling, Valuation, Excel, Risk Analysis, Forecasting, Accounting |

Nothing in the schema privileges these three. An admin adds a fourth without a migration.

### 5.2 Proof templates

The three named in the Detailed PDF:

| Slug | Name | Prompts |
|---|---|---|
| `project-write-up` | Project Write-up | challenge, contribution, outcome, tools |
| `case-study` | Case Study | context, approach, results, learnings |
| `code-sample` | Code Sample | problem, design decisions, trade-offs, testing |

### 5.3 Development fixtures — `NODE_ENV=development` only

The seed **refuses to run fixtures when `NODE_ENV=production`**, and every fixture password is read from `SEED_PASSWORD` with no default. The old system hardcoded `BuildProof123!` for five accounts **in the client bundle**; that is not repeated.

| Fixture | Purpose |
|---|---|
| 1 admin, 2 mentors, 6 builders, 3 company users | one per role |
| 12 proofs | at least one in **every one of the eight** statuses |
| 2 companies | one `VERIFIED`, one `PENDING` |
| 6 opportunities | across role types and all four statuses |
| 20 applications | at least one at **every one of the nine** stages |

Covering every enum value is deliberate: a status with no fixture is a status with no UI and no test.

---

## 6. Firestore → PostgreSQL backfill (ticket `303`)

A one-shot script, `scripts/migrate-from-firestore.ts`. Read-only against Firestore; idempotent against Postgres.

### 6.1 Order

```
1  profiles     → users + builder_profiles          (or users + companies + company_members)
2  categories   → skill_categories + skills
3  proofs       → proofs + proof_skills + proof_files + proof_status_events
4  storage      → storage_objects (re-keyed, re-validated)
5  reviews      → proof_reviews
6  reconcile    → proof_metrics, verify FK integrity, run migration 18
```

### 6.2 Date normalization — the largest single job

Every date in the old model is a string, in four incompatible formats:

| Format | Example | Fields |
|---|---|---|
| ISO 8601 | `2026-07-01T10:00:00Z` | `updatedAt`, `approvedAt`, `joinedAt` |
| Display | `"2 Jul 2026"`, `"5 Aug 2026"` | `publishedAt`, `submittedAt`, `issuedAt`, `startDate` |
| Literal | `"Today"`, `"TBA"` | `notification.time`, `nextCohort` |
| Free text | `"May-Jun 2026 - 6 weeks"` | `proof.timeline` |

```ts
function parseLegacyDate(v: unknown): Date | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object' && '_seconds' in v) return new Date(v._seconds * 1000);
  if (typeof v !== 'string') return null;

  const s = v.trim();
  if (/^(today|tba|n\/a|-)$/i.test(s)) return null;      // sentinel, not a date

  const iso = Date.parse(s);
  if (!Number.isNaN(iso) && /^\d{4}-\d{2}-\d{2}/.test(s)) return new Date(iso);

  const display = /^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/.exec(s);   // "2 Jul 2026"
  if (display) {
    const d = new Date(`${display[2]} ${display[1]}, ${display[3]} UTC`);
    if (!Number.isNaN(d.getTime())) return d;
  }

  unparseable.push({ value: s, context: currentContext });            // report, never guess
  return null;
}
```

`proof.timeline` is **not** parsed into `timelineStart`/`timelineEnd`. `"May-Jun 2026 - 6 weeks"` has no reliable machine reading, and inventing dates would silently corrupt the record. It is carried into `description` as a line and reported for manual entry.

Anything unparseable is written to `migration-report.json`, never guessed.

### 6.3 Status mapping

| Firestore `status` | Postgres `ProofStatus` |
|---|---|
| `"Draft"` | `DRAFT` |
| `"Pending Verification"` | `SUBMITTED` |
| `"Under Review"` | `UNDER_REVIEW` |
| `"Changes Requested"` | `REVISION_REQUESTED` |
| `"Verified"` | `VERIFIED` |
| `"Published"` | `VERIFIED` |
| `"Rejected"` | `REJECTED` |

`badge`, `score`, `attempts`, `escalated`, `sourceFlow`, `programId`, `cover` are **discarded**. Their values are written to the report for the record, then dropped — see C-10.

Every migrated proof gets one synthetic `ProofStatusEvent` with `fromStatus = null`, `actorId = null` and `reason = 'migrated from Firestore'`, so the log is complete from the first row and `restore` has something to read.

### 6.4 Splitting a `profiles` row

The hardest transformation, per C-08. One document became one of two shapes:

```
role: "user"                         role: "company"
  → User (role = BUILDER)              → User (role = COMPANY_USER)
  + BuilderProfile                     + Company
  + BuilderSkill[]  (resolved)         + CompanyMember (role = OWNER)
  + ExperienceEntry[]
  + EducationEntry[]
  + SocialLink[]
```

For company rows: `name` → `Company.legalName` and `displayName`; `bio` → `Company.description`; `website` → `Company.website`; `location` → a single `CompanyOffice` marked primary. `verificationStatus` starts at `UNVERIFIED` — **no company is migrated as verified**, because no verification ever actually happened.

`mentor`, `partner` and `admin` rows become a `User` with the mapped role and nothing else; their module data is out of scope.

### 6.5 Skill resolution

Free-text skills from the old comma-split are matched case-insensitively against the seeded taxonomy, then by trigram similarity ≥ 0.8. Unmatched skills are collected, deduplicated, and written to `migration-report.json` for an admin to add or alias — **never auto-created**, or the taxonomy immediately refills with the `Next.js` / `NextJS` / `next js` triples it exists to prevent.

### 6.6 Storage

Per [`../architecture/file-storage.md`](../architecture/file-storage.md) §11: list, re-key, re-validate magic bytes, insert `StorageObject` with a real `sizeBytes` from `HEAD`.

**Files under `proofs/{uid}/draft/` cannot be attributed to a specific proof.** That is the lasting cost of the `proofId = "draft"` bug — the folder holds every draft upload that user ever made, with no record of which proof each belonged to. They are listed in the report for manual review. Guessing would attach a builder's evidence to the wrong proof.

### 6.7 Verification

The script exits non-zero unless all of the following hold:

```sql
-- No orphaned references.
SELECT COUNT(*) FROM proofs p LEFT JOIN users u ON u.id = p.owner_id WHERE u.id IS NULL;             -- 0
SELECT COUNT(*) FROM proof_files f LEFT JOIN proofs p ON p.id = f.proof_id WHERE p.id IS NULL;       -- 0

-- Every proof has at least one status event.
SELECT COUNT(*) FROM proofs p
  WHERE NOT EXISTS (SELECT 1 FROM proof_status_events e WHERE e.proof_id = p.id);                    -- 0

-- Every verified proof has a timestamp (also enforced by CHECK).
SELECT COUNT(*) FROM proofs WHERE status IN ('VERIFIED','FEATURED') AND verified_at IS NULL;         -- 0

-- Exactly one owner per company.
SELECT company_id FROM company_members WHERE role='OWNER' AND status='ACTIVE'
  GROUP BY company_id HAVING COUNT(*) <> 1;                                                          -- 0 rows

-- Row counts match the Firestore export.
```

Then, and only then, migration 18 runs. A constraint failure at that point is a data problem the report will name.

---

## 7. Rollback

| Situation | Action |
|---|---|
| Migration fails mid-apply | PostgreSQL DDL is transactional; the migration rolls back whole. Fix and re-run |
| A bad migration is already deployed | Write a **forward** migration that reverses it. Never `migrate resolve --rolled-back` against production |
| Backfill produced wrong data | The backfill is idempotent and additive. Truncate the affected tables in FK order and re-run |
| Emergency | Restore from the pre-migration snapshot. Migration 18 is separate precisely so it can be re-run alone |

**Take a snapshot before migration 18.** It is the only one that can fail on data rather than on schema.

---

## 8. CI

```yaml
- run: npx prisma validate
- run: npx prisma migrate deploy      # against an ephemeral database
- run: npx prisma migrate status      # fails on drift
- run: npm test                       # integration tests via testcontainers
```

`prisma migrate status` failing on drift is the check that catches a schema edited without a migration — the single most common way a Prisma project breaks in production.
