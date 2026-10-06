# Ticket 303 — Firestore → PostgreSQL Data Migration

**Complexity:** L · **Order:** 36 · **Dependencies:** `302`

---

## Objective

One-shot, idempotent migration of existing Firestore data (from whichever of the six apps have live production data — realistically `proof-builder` and `company`, since those are the two in scope) into the new PostgreSQL schema. Full design: [`../database/migrations.md`](../database/migrations.md) §6.

This is the **last** ticket because it needs the target schema fully stable and both frontend repos already cut over (`302`) — running a data migration against a schema still being actively developed risks re-running it repeatedly against a moving target.

## Scope

**In:** `scripts/migrate-from-firestore.ts` — reads Firestore (read-only), writes Postgres (idempotent), the full date-normalization pass, the `profiles`-row-splitting logic, skill-taxonomy resolution, storage re-keying, and the post-migration verification suite.

**Out:** migrating data belonging to the `mentor`/`partner`/`admin`/`public` apps' out-of-scope collections (`reviews`, `messages`, program/batch/enrollment data) — only what's needed to populate the two in-scope modules' tables migrates; everything else is left in Firestore or explicitly dropped per the mapping below.

## Dependencies

`302` (both frontend repos already reading from Postgres; this ticket back-fills their historical data).

## Backend tasks

1. **Order of operations**, per [`../database/migrations.md`](../database/migrations.md) §6.1: `profiles → users/companies` → `categories → skill_categories/skills` → `proofs → proofs+relations` → storage re-keying → `reviews → proof_reviews` → final reconciliation.
2. **Date normalization** (§6.2) — the single largest job. Build `parseLegacyDate()` handling ISO 8601, the `"2 Jul 2026"` display format, and sentinel literals (`"Today"`, `"TBA"`) — anything unparseable goes to `migration-report.json`, **never guessed**. `proof.timeline` free text (`"May-Jun 2026 - 6 weeks"`) is explicitly **not** parsed into `timelineStart`/`timelineEnd` — it's carried as a description line and flagged for manual entry.
3. **Status mapping** (§6.3): old `ProofStatus` values map per the table in the migrations doc. `badge`, `score`, `attempts`, `escalated`, `sourceFlow`, `programId`, `cover` are **recorded in the report, then discarded** — not migrated into any column, since none has a target field (see C-01/C-10 in the conflicts doc for why).
4. **Splitting `profiles` rows** (§6.4): a `role: "user"` document becomes `User + BuilderProfile (+ skills/experience/education/links)`; a `role: "company"` document becomes `User + Company + CompanyMember(OWNER)`, with `location` becoming a single primary `CompanyOffice` and `verificationStatus` starting at `UNVERIFIED` for **every** migrated company — no company is migrated as pre-verified, since no real verification ever occurred under the old system. `mentor`/`partner`/`admin` rows become bare `User` rows with the mapped role and nothing else (their module data is out of scope).
5. **Skill resolution** (§6.5): free-text skills matched case-insensitively against the seeded taxonomy, then by trigram similarity ≥0.8. Unmatched skills are **never auto-created** — collected into the report for an admin to add or alias manually, preventing the exact `Next.js`/`NextJS`/`next js` fragmentation this migration exists to fix from silently reappearing.
6. **Storage re-keying** (§6.6): list, re-key to the new convention, re-validate magic bytes per `004`'s rules, insert `StorageObject` rows with real `sizeBytes` from `HEAD`. **Files under `proofs/{uid}/draft/` cannot be reliably attributed to a specific proof** (the old collision bug's lasting cost) — list them in the report for manual review rather than guessing an attribution.
7. **Verification suite** (§6.7): the script exits non-zero unless every check in the migrations doc passes — no orphaned FKs, every proof has ≥1 status event, every `VERIFIED`/`FEATURED` proof has `verifiedAt` set, exactly one active `OWNER` per company, row counts reconcile against the Firestore export.
8. Migration 18 (the raw-SQL constraints/partial-indexes from [`../database/migrations.md`](../database/migrations.md) §4) runs **only after** verification passes — a constraint failure at that point names a real data problem, not a schema bug.

## Database tasks

Run migrations 1–17 (already applied as each owning ticket landed) if not already in the target environment; the script itself performs the data load; migration 18 (constraints) runs last per the migration order in [`../database/migrations.md`](../database/migrations.md) §2.

## API tasks

None — this is an offline script, not an API surface.

## Validation rules

The magic-byte/MIME re-validation on every migrated file (reusing `004`'s logic) — a file that was accepted under the old system's non-existent MIME checking may not pass the new one, and must be quarantined, not silently imported.

## Acceptance criteria

Per [`../database/migrations.md`](../database/migrations.md) §6.7 and §7:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | the full Firestore dataset | migrated | zero orphaned foreign keys across every table |
| AC-2 | every migrated proof | checked | has at least one `ProofStatusEvent` — synthesized as `fromStatus=null, actorId=null, reason='migrated from Firestore'` if none existed |
| AC-3 | every proof migrated with a `VERIFIED`/`FEATURED`-mapped status | checked | has a non-null `verifiedAt` — satisfying the `CHECK` constraint before migration 18 even runs |
| AC-4 | every migrated company | checked | has exactly one active `OWNER` membership |
| AC-5 | a date string in an unrecognized format | encountered during migration | appears in `migration-report.json`, is **not** guessed or silently dropped |
| AC-6 | a skill string with no taxonomy match above the similarity threshold | encountered | appears in the report; **no new `Skill` row is auto-created** |
| AC-7 | the script | run a second time against the same Firestore export | is fully idempotent — no duplicate rows, safe to re-run after fixing a reported issue |
| AC-8 | migration 18's constraints | applied after verification passes | succeed cleanly — proving the backfilled data actually satisfies every invariant the new schema enforces |

## Notes for the implementer

**Take a database snapshot before running migration 18** — per [`../database/migrations.md`](../database/migrations.md) §7, it's the one migration that can fail on *data* rather than on schema, and it's designed to be re-runnable in isolation after a data fix. Do not attempt to make this script "smart" about ambiguous cases (dates, skills, draft-folder attribution) — the report-and-flag pattern throughout is deliberate: a human decision beats a wrong guess every time in a one-shot migration with no do-over.
