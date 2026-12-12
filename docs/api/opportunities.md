# API — Opportunities

12 endpoints. Read [`conventions.md`](conventions.md) first.

---

## Endpoint index

| Method | Path | Minimum role |
|---|---|---|
| `POST` | `/companies/:companyId/opportunities` | `RECRUITER` |
| `GET` | `/companies/:companyId/opportunities` | `VIEWER` |
| `GET` | `/opportunities/:id` | `VIEWER` of the owning company |
| `PATCH` | `/opportunities/:id` | `RECRUITER` |
| `DELETE` | `/opportunities/:id` | `RECRUITER`, `DRAFT` only |
| `PUT` | `/opportunities/:id/skills` | `RECRUITER` |
| `POST` | `/opportunities/:id/publish` | `RECRUITER` |
| `POST` | `/opportunities/:id/close` | `RECRUITER` |
| `POST` | `/opportunities/:id/archive` | `RECRUITER` |
| `POST` | `/opportunities/:id/restore` | `RECRUITER` |
| `POST` | `/opportunities/:id/duplicate` | `RECRUITER` |
| `GET` | `/public/opportunities` | public |
| `GET` | `/public/companies/:companySlug/opportunities/:slug` | public |

---

## 1. CRUD

### `POST /companies/:companyId/opportunities` → `201`

Create a draft. A draft can be created at any verification status; **publishing** is what requires verification.

```json
{
  "title": "Backend Engineer",
  "description": "You will own the services behind our proof verification pipeline…",
  "responsibilities": "- Design and ship API services\n- Own reliability for your services",
  "requirements": "- 3+ years with Node.js or a comparable runtime\n- Comfortable with PostgreSQL",
  "type": "FULL_TIME",
  "workMode": "HYBRID",
  "experienceLevel": "MID",
  "officeId": "o1a2b3c4-…",
  "locationText": null,
  "skills": [
    { "skillId": "s1…", "isRequired": true },
    { "skillId": "s2…", "isRequired": false }
  ],
  "compensationMin": 1800000,
  "compensationMax": 2600000,
  "compensationCurrency": "INR",
  "compensationPeriod": "YEARLY",
  "headcount": 2,
  "applicationDeadline": "2026-09-30T23:59:59.000Z",
  "hiringManagerId": "u3…"
}
```

| Field | Required at create | Required at publish | Rules |
|---|:-:|:-:|---|
| `title` | ✅ | ✅ | 5–160 |
| `type` | ✅ | ✅ | one of ten. **Frozen once published** |
| `workMode` | ✅ | ✅ | `ON_SITE` \| `HYBRID` \| `REMOTE` |
| `experienceLevel` | ✅ | ✅ | |
| `description` | — | ✅ | ≥ 100, ≤ 20,000, Markdown, no HTML |
| `responsibilities`, `requirements` | — | — | ≤ 10,000 each |
| `skills` | — | ✅ | 1–20, all active, no duplicates |
| `officeId` | — | ✅ if not `REMOTE` | must belong to this company |
| `locationText` | — | — | ≤ 160. For remote timezone/region constraints |
| `compensation*` | — | — | all-or-nothing; `min ≤ max`; minor units |
| `headcount` | — | — | ≥ 1, default 1 |
| `applicationDeadline` | — | — | must be **in the future** at publish |
| `hiringManagerId` | — | — | must be an active member of this company |

#### Response `201`

```json
{
  "data": {
    "id": "op1a2b3c-…",
    "slug": "backend-engineer",
    "companyId": "c3d4e5f6-…",
    "title": "Backend Engineer",
    "description": "You will own the services…",
    "responsibilities": "- Design and ship API services\n- Own reliability for your services",
    "requirements": "- 3+ years with Node.js…",
    "type": "FULL_TIME",
    "workMode": "HYBRID",
    "experienceLevel": "MID",
    "office": { "id": "o1a2b3c4-…", "label": "Bengaluru HQ", "city": "Bengaluru", "country": "IN" },
    "locationText": null,
    "skills": [
      { "skill": { "id": "s1…", "slug": "typescript", "name": "TypeScript" }, "isRequired": true },
      { "skill": { "id": "s2…", "slug": "postgresql", "name": "PostgreSQL" }, "isRequired": false }
    ],
    "compensation": { "min": 1800000, "max": 2600000, "currency": "INR", "period": "YEARLY" },
    "headcount": 2,
    "applicationDeadline": "2026-09-30T23:59:59.000Z",
    "hiringManager": { "id": "u3…", "displayName": "Meera Nair" },
    "status": "DRAFT",
    "createdAt": "2026-08-06T10:30:00.000Z",
    "updatedAt": "2026-08-06T10:30:00.000Z",
    "publishedAt": null,
    "closedAt": null,
    "applicationCount": 0
  }
}
```

`slug` is unique **within the company**, not globally — `orbit-commerce/backend-engineer` and `acme/backend-engineer` coexist.

| Status | Code | When |
|---|---|---|
| `422` | `COMPENSATION_RANGE_INVALID` | partial range, or `min > max` |
| `422` | `REFERENCED_ENTITY_NOT_FOUND` | office or hiring manager not in this company |
| `403` | `COMPANY_FORBIDDEN` | caller is below `RECRUITER` |

---

### `GET /companies/:companyId/opportunities` → `200`

**One filterable list covering every state and every role type.**

| Parameter | Type | Default |
|---|---|---|
| `status` | `OpportunityStatus`, repeatable | all except `ARCHIVED` |
| `type` | `OpportunityType`, repeatable | all |
| `workMode` | enum | — |
| `experienceLevel` | enum, repeatable | — |
| `officeId` | uuid | — |
| `hiringManagerId` | uuid | — |
| `skillId` | uuid, repeatable | — |
| `q` | string ≥ 2 | — |
| `sort` | `createdAt` \| `publishedAt` \| `title` \| `applicationCount` | `createdAt` |
| `limit`, `cursor` | | 20 |

```http
GET /api/v1/companies/c3d4e5f6-…/opportunities?status=PUBLISHED&type=INTERNSHIP&type=GRADUATE
```

> **This one endpoint is every v2 *Jobs* nav page.** *All Hiring* is no filter; *Drafts*, *Published*, *Closed*, *Archived* are `status`; *Opportunity Types* is `type`.
>
> v2 is explicit: "one filterable view across all role types, replacing nine separate type pages." There are no per-type endpoints, and adding one would be a regression.

Each item carries `applicationCount` and `newApplicationCount` (at `APPLIED`, last 7 days) so a list view needs no follow-up requests.

---

### `PATCH /opportunities/:id` → `200`

Any subset of the create fields, except `type` and `title` once published.

| Status | Code | When |
|---|---|---|
| `409` | `OPPORTUNITY_FIELD_FROZEN` | changing `type`, `title` or `slug` on a published opportunity. `details.frozenFields` |
| `409` | `OPPORTUNITY_INVALID_TRANSITION` | editing an `ARCHIVED` opportunity |

Everything else stays editable on a live posting so it can be corrected — a typo in a salary band should not require unpublishing. **Every edit to a published opportunity is audited.**

`type` is frozen because changing a live posting's role type would invalidate every application already in its pipeline.

### `DELETE /opportunities/:id` → `204`

`DRAFT` only. Anything published is closed and archived, never deleted — applications reference it.

### `PUT /opportunities/:id/skills` → `200`

Replace the whole set.

```json
{ "skills": [ { "skillId": "s1…", "isRequired": true }, { "skillId": "s2…", "isRequired": false } ] }
```

1–20 items, no duplicates, all active.

---

## 2. Lifecycle

```
DRAFT ──publish──▶ PUBLISHED ──close──▶ CLOSED ──archive──▶ ARCHIVED
                                           ▲                    │
                                           └─────restore────────┘
```

### `POST /opportunities/:id/publish` → `200`

`DRAFT` → `PUBLISHED`. Sets `publishedAt`, freezes `type`/`title`/`slug`, freezes the company slug.

#### Gate 1 — company verification, `409`

```json
{
  "error": {
    "code": "COMPANY_NOT_VERIFIED",
    "message": "This company must be verified before publishing an opportunity.",
    "details": { "verificationStatus": "PENDING" }
  }
}
```

A suspended company gets `403 COMPANY_SUSPENDED`.

#### Gate 2 — completeness, `422`

```json
{
  "error": {
    "code": "OPPORTUNITY_INCOMPLETE",
    "message": "This opportunity is not ready to publish.",
    "details": {
      "unmet": [
        { "field": "description", "rule": "minLength", "expected": 100, "actual": 0 },
        { "field": "skills",      "rule": "minItems",  "expected": 1,   "actual": 0 },
        { "field": "officeId",    "rule": "requiredForWorkMode", "workMode": "HYBRID" }
      ]
    }
  }
}
```

**Every** unmet condition, not the first.

#### Gate 3 — deadline, `422`

`applicationDeadline` in the past is `OPPORTUNITY_DEADLINE_PASSED`.

### `POST /opportunities/:id/close` → `200`

`PUBLISHED` → `CLOSED`. Sets `closedAt`. Removed from public listings; **no longer accepts applications; the existing pipeline remains fully workable.**

Closing does not touch any application. Candidates mid-process stay mid-process — that is the entire point of a separate `CLOSED` state.

### `POST /opportunities/:id/archive` → `200`

`CLOSED` only. Hidden from company list views by default (`?status=ARCHIVED` reveals them). Read-only: no stage transitions on its applications.

### `POST /opportunities/:id/restore` → `200`

`ARCHIVED` → `CLOSED`.

### `CLOSED → PUBLISHED` is not supported

There is no reopen endpoint. Reopening would corrupt the meaning of `closedAt` and of every application's stage history — an application would show a gap during which the opportunity was closed. Use `duplicate`.

### `POST /opportunities/:id/duplicate` → `201`

Creates a `DRAFT` copy: every field, plus skills. **Not** copied: `status`, `slug` (regenerated, suffixed if needed), timestamps, applications.

This is the supported path for reposting a closed role, and for creating a variant of an existing one.

---

## 3. Public

### `GET /public/opportunities` → `200`

The public job board. `status = PUBLISHED`, company `VERIFIED` and not suspended, deadline in the future or absent.

| Parameter | Type |
|---|---|
| `type` | enum, repeatable |
| `workMode` | enum, repeatable |
| `experienceLevel` | enum, repeatable |
| `skillSlug` | string, repeatable |
| `companySlug` | string |
| `country` | ISO alpha-2 |
| `city` | string |
| `q` | string ≥ 2 — trigram over title |
| `sort` | `publishedAt` \| `applicationDeadline` |
| `limit`, `cursor` | |

```json
{
  "data": [
    {
      "slug": "backend-engineer",
      "title": "Backend Engineer",
      "type": "FULL_TIME",
      "workMode": "HYBRID",
      "experienceLevel": "MID",
      "location": { "city": "Bengaluru", "region": "Karnataka", "country": "IN" },
      "compensation": { "min": 1800000, "max": 2600000, "currency": "INR", "period": "YEARLY" },
      "skills": [ { "slug": "typescript", "name": "TypeScript", "isRequired": true } ],
      "applicationDeadline": "2026-09-30T23:59:59.000Z",
      "publishedAt": "2026-08-01T09:00:00.000Z",
      "company": {
        "slug": "orbit-commerce",
        "displayName": "Orbit Commerce",
        "logoUrl": "https://s3.…?X-Amz-Signature=…",
        "isVerified": true
      },
      "description": "Own the order service end to end.",
      "headcount": 2
    }
  ],
  "meta": { "nextCursor": "…", "hasMore": true }
}
```

> This is what the v2 Proof Builder page *Career > Opportunities > All Opportunities* renders.

### `GET /public/companies/:companySlug/opportunities/:slug` → `200`

Full public detail: the fields above plus `description`, `responsibilities`, `requirements`, `headcount`, and the office's city/region/country.

Authenticated builders additionally receive:

```json
"viewer": { "hasApplied": true, "applicationId": "a1b2c3d4-…", "applicationStage": "SHORTLISTED" }
```

so the client can render "Applied" instead of "Apply" without a second request. Anonymous callers get `"viewer": null`.

#### Never present in a public response

`id` · `companyId` · `hiringManagerId` and the hiring manager's name · `applicationCount` · internal notes · the office street address · `createdAt`/`updatedAt`.

`applicationCount` is deliberately withheld: it is competitive information for the company and discouraging for a candidate.

---

## 4. The ten role types

`FULL_TIME` · `PART_TIME` · `INTERNSHIP` · `APPRENTICESHIP` · `FREELANCE` · `CONTRACT` · `CAMPUS` · `GRADUATE` · `REMOTE` · `WALK_IN`

Verbatim from the v2 *Create Opportunity* picker.

`REMOTE` is a work mode masquerading as a role type in the source list — an internship can also be remote. It is retained for fidelity to the picker, while `workMode` carries the real semantics. A client should filter on `workMode=REMOTE` to find remote work of any type, and on `type=REMOTE` only to match the picker's own category. See [`../assumptions-and-decisions.md`](../assumptions-and-decisions.md) `AD-07`.
