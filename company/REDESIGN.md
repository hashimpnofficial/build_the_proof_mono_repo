# Company workspace redesign

Implemented dashboard, talent discovery, job editor, challenge editor/management, application review, saved talent, company profile/media, messages and settings. Existing offices, team and verification URLs remain usable. Candidate challenge submissions and conversation replies live in proof-builder; public career pages live in public.

## Run and rollout
1. Back up the target database and review `backend/prisma/migrations/20261001120000_company_workspace/migration.sql`.
2. From backend run `npm.cmd exec prisma migrate deploy`, then `npm.cmd run prisma:generate`.
3. Deploy backend, company, proof-builder and public together. The capabilities endpoint enables new workflows once the additive migration exists.
4. Preserve configured API, cookie, CORS and app-origin variables. Start company with `npm.cmd run dev` (port 5005).

The configured Supabase database was not modified. All database verification used a disposable local PostgreSQL 15 container.

## Scope
Challenges support public briefs, resources, proof snapshots, explicit evidence consent, reviews, ranked winners and lifecycle controls. Rewards are descriptive; no payment processing. Messages support text, polling, unread counts and idempotent retries. Notification preferences apply to applications, messages and challenge outcomes.

## Validation
- Company typecheck, lint and production build.
- Backend typecheck/build; modified backend files linted. Repository-wide lint has existing errors in auth.service.ts and proof.controller.ts.
- Proof-builder and public typechecks and production builds.
- 404 focused regression tests plus 3 real PostgreSQL integration tests. New tests cover role/company isolation, validation, consent, overlapping experience, challenge lifecycle, concurrent message retries and saved-profile privacy.
- Browser rendering checked for all nine pages at 1440, 1024 and 390 pixels with network-intercepted test fixtures. No horizontal page overflow. Candidate profile drawer, job draft save, message send, mobile navigation, candidate submission and public career view passed browser checks. Reviewed dashboard, talent and mobile job-editor captures.

## Implementation notes
Talent aggregates candidates before pagination. The current implementation computes experience and proof aggregates in application memory; move those aggregates into indexed database queries for very large directories. Signed evidence/media URLs expire. Failed uploads preserve the form; draft IDs persist after publishing errors. Private or ineligible saved profiles are redacted and removable.

The migration also repairs pre-existing migration-history gaps for users.onboardingStep, proofs.contentBlocks and interview_schedules without overwriting existing records.
