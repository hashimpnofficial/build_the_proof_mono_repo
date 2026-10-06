# Feature — Opportunity Management

**Requirements:** `CO-15`, `CO-16`, `CO-17`, `CO-18`, `CO-19`, `CO-20`, `CO-21`, `CO-22`
**Tickets:** `110`, `111`, `112`
**API:** [`../../api/opportunities.md`](../../api/opportunities.md)

---

## What it does

Job postings. Create, describe, publish, close, archive, and list — for ten role types, as one filterable resource rather than nine separate ones.

Entirely greenfield. There is no `Opportunity`/`Job` type or collection anywhere in the old codebase.

---

## One list, ten types, not ten pages

The Detailed PDF's earlier draft had a separate nav page per role type. v2 explicitly reverses that:

> Opportunity Types — **One filterable view across all role types, replacing nine separate type pages.**

`OpportunityType` is a single enum column (`FULL_TIME`, `PART_TIME`, `INTERNSHIP`, `APPRENTICESHIP`, `FREELANCE`, `CONTRACT`, `CAMPUS`, `GRADUATE`, `REMOTE`, `WALK_IN`) with one list endpoint and a `type` query filter. There is no per-type table, route, or resource anywhere in the design — adding one would be a regression back to the earlier, superseded draft.

### `type` versus `workMode`

`REMOTE` appears in the type list, but it's really describing *where the work happens*, not *what kind of role it is* — an internship can also be remote. Rather than quietly dropping `REMOTE` from the type enum (breaking fidelity with v2's picker) or conflating the two concepts, the schema carries both: `type` (kept verbatim, ten values) and a separate `workMode` (`ON_SITE`/`HYBRID`/`REMOTE`) that carries the actual semantics. A client wanting "all remote work regardless of type" filters on `workMode`; matching v2's own picker category means filtering on `type=REMOTE`. See `AD-07` in [`../../assumptions-and-decisions.md`](../../assumptions-and-decisions.md).

---

## Lifecycle

```
DRAFT ──publish──▶ PUBLISHED ──close──▶ CLOSED ──archive──▶ ARCHIVED
                                           ▲                    │
                                           └─────restore────────┘
```

### Publishing is gated, drafting isn't

A draft can be created and edited at **any** company verification status — there's no reason to block someone from writing a job description before their company is verified. Publishing is where verification is checked:

```json
{ "code": "COMPANY_NOT_VERIFIED", "details": { "verificationStatus": "PENDING" } }
```

Plus a completeness gate reporting every unmet field at once (description length, ≥ 1 skill, office required unless remote, deadline in the future).

### Closing is not archiving is not deleting

Three distinct states for a reason:

| State | Public | Accepts applications | Pipeline workable |
|---|:-:|:-:|:-:|
| `PUBLISHED` | ✅ | ✅ | ✅ |
| `CLOSED` | ❌ | ❌ | ✅ |
| `ARCHIVED` | ❌ | ❌ | read-only |

**Closing an opportunity does not touch its applications.** A recruiter can still move a `CLOSED` opportunity's candidates through `INTERVIEW → OFFER → HIRED` — closing means "stop accepting new applicants," not "abandon the ones already in flight."

### No reopening — duplicate instead

`CLOSED → PUBLISHED` doesn't exist. Reopening would corrupt what `closedAt` means and leave every existing application's stage history showing a gap during which the role was supposedly closed. `POST /opportunities/:id/duplicate` creates a fresh `DRAFT` copy — the correct way to repost a role.

### Frozen fields once published

`type`, `title`, and `slug` freeze at `PUBLISHED`. Everything else — description, compensation, skills — stays editable, because a live posting with a typo in the salary band shouldn't require unpublishing to fix. Every such edit is audited.

`type` specifically freezes because changing a live posting's role type would retroactively invalidate the context every existing application was submitted under.

---

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | an `UNVERIFIED` company | it creates a draft opportunity | succeeds |
| AC-2 | that same draft | publish is attempted | `409 COMPANY_NOT_VERIFIED` |
| AC-3 | a `VERIFIED` company's opportunity missing skills and an office (workMode=ON_SITE) | publish is attempted | `422` listing **both** missing fields |
| AC-4 | a `PUBLISHED` opportunity | its `type` is changed | `409 OPPORTUNITY_FIELD_FROZEN` |
| AC-5 | a `PUBLISHED` opportunity | its `description` is changed | succeeds, and an audit entry is written |
| AC-6 | a `PUBLISHED` opportunity with 12 active applications | it is closed | `CLOSED`; all 12 applications remain movable through every stage |
| AC-7 | a `CLOSED` opportunity | reopening is attempted | no such endpoint exists — `404` on the route |
| AC-8 | a `CLOSED` opportunity | it is archived, then duplicated | the archived original is untouched; the duplicate is a fresh `DRAFT` with a new slug |
| AC-9 | a company's opportunity list | filtered `?type=INTERNSHIP&type=GRADUATE` | only those two types, from one endpoint |
| AC-10 | an opportunity with `workMode=REMOTE` | published with no `officeId` | succeeds — office is only required for `ON_SITE`/`HYBRID` |
| AC-11 | an opportunity with `compensationMin` set but no `compensationMax` | saved | `422 COMPENSATION_RANGE_INVALID` — all-or-nothing |
| AC-12 | a `hiringManagerId` belonging to a different company | set on an opportunity | `422 REFERENCED_ENTITY_NOT_FOUND` |

---

## Out of scope

Approval workflows before publish (beyond company verification) · scheduled/future-dated publishing · A/B testing job descriptions · opportunity templates · salary benchmarking.
