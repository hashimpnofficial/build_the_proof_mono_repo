# Ticket 105 — Verification Workflow

**Complexity:** M · **Order:** 18 · **Dependencies:** `102`, `004`, `006`

---

## Objective

Company verification: submit, approve, reject, suspend, reinstate — establishing that a company is real before it can publish opportunities or reach candidates. Feature spec: [`../features/company/03-verification-and-admin.md`](../features/company/03-verification-and-admin.md).

**Entirely greenfield.** Closest prior art is `approveProgram`/`rejectProgram` in the old mentor app — a usable *shape* for a different entity, never applied to companies.

## Scope

**In:** `company_verification_documents` table, the submit/approve/reject/suspend/reinstate transitions, the suspension-as-join-predicate design.

**Out:** the admin directory list endpoint (`106`); automated/third-party verification (out of scope entirely, see feature spec).

## Dependencies

`102` (submission requires ≥1 office), `004` (document uploads), `006` (every decision is audited).

## Backend tasks

1. `POST /companies/:id/verification/submit`: prerequisite check — `legalName`, `website`, ≥1 office, ≥1 document — **all failures reported at once** (`422 COMPANY_VERIFICATION_INCOMPLETE` with `details.unmet: [...]`). Allowed only from `UNVERIFIED`/`REJECTED` (`409 COMPANY_VERIFICATION_NOT_SUBMITTABLE` otherwise).
2. `POST /admin/companies/:id/verification/approve` and `.../reject`: **platform `ADMIN` only — no company role reaches these, not even `OWNER`.** This is the load-bearing authorization rule of the whole feature; implement it as a direct `requirePlatformRole('ADMIN')` guard, not a company-role check that happens to exclude everyone.
3. Rejection requires `reason` ≥ 20 chars, stored and returned to the company (`VERIFICATION_REASON_REQUIRED` otherwise).
4. `POST /admin/companies/:id/suspend` / `.../reinstate`: sets/clears `isSuspended` — a **separate boolean from `verificationStatus`**, so reinstatement doesn't require re-verification.
5. **The suspension effect is a join predicate, not a bulk rewrite.** Every public opportunity/career-page query must include `companies.is_suspended = false` in its `WHERE`/`JOIN` clause — implement and document this predicate once, reused by `112`'s public endpoints. Suspending/reinstating is then a single-row write with zero cascading writes to opportunities, regardless of how many the company has published.
6. A suspended company retains dashboard access and can continue working its existing pipeline (`121` will build on this) — suspension only removes *new* public reach, never strands in-flight candidates.

## Database tasks

Migration `14_company_verification` per [`../database/migrations.md`](../database/migrations.md) §2 — `company_verification_documents` table (objectId unique FK to `storage_objects`, label). `isSuspended`/`suspendedAt`/`suspensionReason` columns should already exist on `companies` from `100`'s full-schema migration; if not, add here. CHECK constraint from §4.3: `company_verified_at_present`.

## API tasks

`POST /companies/:id/verification/submit`, `GET /companies/:id/verification`, `POST /admin/companies/:id/verification/{approve,reject}`, `POST /admin/companies/:id/{suspend,reinstate}` — [`../api/company.md`](../api/company.md) §6–7.

## Validation rules

VR-84 through VR-88: prerequisite completeness (all reported), submittable-state guard, rejection/suspension reason length, document count ≤10.

## Acceptance criteria

Full AC list from [`../features/company/03-verification-and-admin.md`](../features/company/03-verification-and-admin.md) — 12 criteria, notably:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a company missing `website` and offices | submission attempted | `422` listing **both** |
| AC-2 | a `VERIFIED` company | its own `OWNER` calls the approve endpoint | `403` — no company role reaches it |
| AC-3 | a `VERIFIED` company with 3 published opportunities (test once `111` exists; stub the check now) | suspended | all 3 vanish from public listings with **zero writes** to the opportunities table |
| AC-4 | that suspended company | a recruiter moves an existing application (once `121` exists) | succeeds — pipeline stays workable |
| AC-5 | a company approval | it succeeds | an `AuditLog` entry is written in the same transaction |

## Notes for the implementer

AC-3 and AC-4 can't be fully exercised until `111`/`121` exist — write them as integration tests now against a stubbed/minimal opportunity fixture, and re-verify once those tickets land. The join-predicate design is the whole point of this ticket; do not let a later ticket "simplify" it into a bulk status update on opportunities — that would silently reintroduce an O(n) suspend operation.
