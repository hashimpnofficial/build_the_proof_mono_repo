# Ticket 122 — Company-side Application Views & Bulk Actions

**Complexity:** M · **Order:** 32 · **Dependencies:** `121`

---

## Objective

Every v2 *Pipeline* and *Candidates* nav page, collapsed into one filterable list plus a dedicated stage-counts endpoint, plus bulk stage moves for working a board efficiently. Feature spec: [`../features/company/05-application-pipeline-management.md`](../features/company/05-application-pipeline-management.md) "Views".

## Scope

**In:** `GET /companies/:companyId/applications` (with the full filter set), `GET /companies/:companyId/applications/stage-counts`, `POST /applications/bulk-stage`.

**Out:** the builder-side mirror (`123`).

## Dependencies

`121` (stages and their history must exist to filter/count/act on).

## Backend tasks

1. `GET /companies/:companyId/applications`: **one endpoint** for all nine v2 Pipeline pages plus the three Candidates shortcuts. Filters: `opportunityId`, `stage` (repeatable), `hasProofs` (the *Proof Submitted* page), `appliedAfter`/`appliedBefore` (the *New Applications* page combines this with `stage=APPLIED`), `q` (applicant name/headline), `skillId` (repeatable), `includeWithdrawn`.
2. Each row's applicant is presented by **username and public profile fields only** — never email/phone, regardless of the applicant's `showEmail`/`showPhone` settings (those govern their *public* profile, not a company's view of an application against them).
3. `GET /companies/:companyId/applications/stage-counts?opportunityId=`: **one `GROUP BY stage` query**, not a client-side reduction over a fully-fetched list. **Always returns all nine stage keys, zeros included** — a client rendering nine pipeline columns must never have to distinguish "zero" from "key missing."
4. `POST /applications/bulk-stage`: up to 100 application IDs, all must belong to the caller's company. **Each evaluated independently** — a per-item result (`succeeded`/`failed` arrays), `200` even with partial failures. Not an all-or-nothing transaction: one terminal application in a batch of 99 valid ones must not block the other 99.

## Database tasks

No new tables. Confirm the compound index `(opportunityId, stage, createdAt DESC, id DESC)` from `120`'s migration supports both the list and the stage-counts query efficiently — verify with `EXPLAIN ANALYZE` against seeded volume (target: stage-counts on 5,000 applications in <200ms p95, per [`../architecture/technical-design.md`](../architecture/technical-design.md) §11).

## API tasks

`GET /companies/:companyId/applications`, `GET /companies/:companyId/applications/stage-counts`, `POST /applications/bulk-stage` — [`../api/applications.md`](../api/applications.md) §3, §4.

## Validation rules

VR-123: bulk `applicationIds` 1–100, all within the caller's company (checked server-side, not trusted from the client — a smuggled ID from another company must fail per-item, not leak a cross-company mutation).

## Acceptance criteria

Full list from [`../features/company/05-application-pipeline-management.md`](../features/company/05-application-pipeline-management.md), notably:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | every v2 Pipeline/Candidates nav page mapping in the API doc | exercised via query params | each returns the correct filtered set from the **one** endpoint |
| AC-2 | an opportunity with 5,000 applications across all 9 stages | stage-counts requested | all 9 keys present (zeros included), single query, <200ms p95 |
| AC-3 | a bulk request over 40 applications, one already `HIRED` | submitted | 39 succeed, 1 reported as failed with its specific error code — not a rollback of the 39 |
| AC-4 | a bulk request containing an application ID belonging to a different company | submitted | that item fails per-item with `403`; other valid items in the batch still succeed |
| AC-5 | any company-side application list response | inspected | applicant email/phone never present, regardless of the applicant's own profile privacy settings |

## Notes for the implementer

The applicant-presentation rule (AC-5) is easy to violate accidentally if the response mapper reuses the builder-profile module's "authenticated view" DTO instead of its public one — use the **public** applicant projection here even though the caller is authenticated, since the caller's authentication doesn't grant them the applicant's private contact info.
