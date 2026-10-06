# Ticket 123 — Builder-side Application Mirror

**Complexity:** S · **Order:** 33 · **Dependencies:** `121`

---

## Objective

The builder's own view of their applications — every v2 *Career > Applications* nav page — with the strict privacy boundary that hides internal company information. Feature spec: [`../features/company/05-application-pipeline-management.md`](../features/company/05-application-pipeline-management.md) "Views" (builder side).

## Scope

**In:** `GET /applications` (builder-scoped), `GET /applications/:id` (dual-audience — the applicant's projection is this ticket's responsibility; the company's projection is `122`'s).

**Out:** any mutation — a builder never changes their own application's stage.

## Dependencies

`121` (stages must exist to mirror).

## Backend tasks

1. `GET /applications`: scoped to `req.auth.userId` **always** — never accepts a `builderId` parameter that could be used to view someone else's applications. Filters: `stage` (repeatable), `outcome` (`HIRED`/`REJECTED` shorthand for the v2 *Outcome* page), `companySlug`, `includeWithdrawn`.
2. `GET /applications/:id`: serves both audiences from one route by branching on caller identity — applicant gets this ticket's projection, a company member of the owning company gets `122`'s projection, anyone else gets `404`.
3. **The applicant-facing mapper structurally excludes** `internalNote`, `rejectionReason`, and every `ApplicationStageEvent.note` — these fields are never read by this mapper, not merely omitted by convention. Build it as a from-scratch object construction (explicit field list) per [`../architecture/technical-design.md`](../architecture/technical-design.md) §4, never a spread of the full entity.
4. `candidateMessage` **is** included — it's the one field a company can choose to show the applicant, separate from their internal notes.

## Database tasks

None — read-only against tables from `120`/`121`.

## API tasks

`GET /applications`, `GET /applications/:id` (applicant projection) — [`../api/applications.md`](../api/applications.md) §2.

## Validation rules

Standard list-query validation; `outcome` restricted to `HIRED`/`REJECTED`.

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | every v2 *Career > Applications* page (All, Submitted, Proof Review, Qualified, Shortlisted, Assessment, Interview, Outcome) | mapped to a query | each is this one endpoint with the documented filter — no separate resource per page |
| AC-2 | a rejected application with an internal `rejectionReason` and stage-event `note`s | the applicant views it | the response contains **neither field**, at any nesting level — verified by a key-set snapshot test, not a spot check |
| AC-3 | a `candidateMessage` set on a rejection | the applicant views it | present and shown |
| AC-4 | builder A | requests `GET /applications/:id` for builder B's application | `404` |
| AC-5 | a company member of the owning company | requests the same `GET /applications/:id` | receives the company projection (from `122`'s mapper), including internal fields |
| AC-6 | a builder | attempts `GET /applications?builderId=<someone-else>` | the parameter is rejected or ignored — the scope is always the authenticated caller, never client-supplied |

## Notes for the implementer

AC-2 is the ticket's entire reason for existing — write it as an automated key-set assertion (`Object.keys(response).sort()` against a fixed allowlist) per the pattern in [`../architecture/technical-design.md`](../architecture/technical-design.md) §4, not a manual "looks right" review. A field silently added to the entity later must fail this test until a human decides whether it's applicant-visible.
