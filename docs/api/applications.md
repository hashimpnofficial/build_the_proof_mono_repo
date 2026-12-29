# API — Applications

12 endpoints. Read [`conventions.md`](conventions.md) first.

Pipeline: [`../workflows/application-pipeline.md`](../workflows/application-pipeline.md)

This is where the two modules meet: an application carries verified proofs.

---

## Endpoint index

| Method | Path | Auth |
|---|---|---|
| `POST` | `/opportunities/:opportunityId/applications` | `BUILDER` |
| `GET` | `/applications` | builder (own) |
| `GET` | `/applications/:id` | applicant or company `VIEWER` |
| `POST` | `/applications/:id/withdraw` | applicant |
| `POST` | `/applications/:id/proofs` | applicant |
| `DELETE` | `/applications/:id/proofs/:attachmentId` | applicant |
| `GET` | `/companies/:companyId/applications` | company `VIEWER` |
| `GET` | `/companies/:companyId/applications/stage-counts` | company `VIEWER` |
| `POST` | `/applications/:id/stage` | `RECRUITER` or named `HIRING_MANAGER` |
| `POST` | `/applications/:id/reject` | `RECRUITER` or named `HIRING_MANAGER` |
| `PATCH` | `/applications/:id/notes` | `RECRUITER` or named `HIRING_MANAGER` |
| `POST` | `/applications/bulk-stage` | `RECRUITER` |
| `GET` | `/applications/:id/history` | company `VIEWER` |

---

## 1. Applying

### `POST /opportunities/:opportunityId/applications` → `201`

```json
{
  "coverNote": "I've shipped two production Node services and my verified proof covers the reliability work directly.",
  "proofIds": ["9f1c8b2e-…", "a72d3e4f-…"]
}
```

| Field | Required | Rules |
|---|:-:|---|
| `coverNote` | — | ≤ 2,000, plain text |
| `proofIds` | — | ≤ 5, each `VERIFIED` or `FEATURED` **and owned by the applicant** |

#### Guards

| Guard | Failure |
|---|---|
| Platform role is `BUILDER` | `403 FORBIDDEN` |
| Opportunity is `PUBLISHED` | `409 APPLICATION_CLOSED` |
| Deadline in the future | `409 APPLICATION_CLOSED` — `details.reason = "deadline_passed"` |
| Company is `VERIFIED` and not suspended | `404` — an unpublishable opportunity is not publicly visible |
| Not already applied | `409 APPLICATION_ALREADY_EXISTS` |
| Not a member of the hiring company | `403 CANNOT_APPLY_TO_OWN_COMPANY` |
| Each proof is owned by the applicant | `403 PROOF_NOT_OWNED_BY_APPLICANT` |
| Each proof is `VERIFIED` or `FEATURED` | `422 PROOF_NOT_ATTACHABLE` |

Created in one transaction: the application at stage `APPLIED`, one `ApplicationStageEvent` (`null → APPLIED`), and one `ApplicationProof` per proof with a **snapshot**.

#### Response `201`

```json
{
  "data": {
    "id": "ap1a2b3c-…",
    "stage": "APPLIED",
    "coverNote": "I've shipped two production Node services…",
    "createdAt": "2026-08-06T10:30:00.000Z",
    "stageChangedAt": "2026-08-06T10:30:00.000Z",
    "withdrawnAt": null,
    "opportunity": {
      "slug": "backend-engineer",
      "title": "Backend Engineer",
      "type": "FULL_TIME",
      "workMode": "HYBRID",
      "company": { "slug": "orbit-commerce", "displayName": "Orbit Commerce",
                   "logoUrl": "https://s3.…", "isVerified": true }
    },
    "proofs": [
      { "id": "apf1…", "proofSlug": "d2c-launch-campaign-38-lower-cac",
        "title": "D2C Launch Campaign: 38% Lower CAC",
        "summary": "A six-week acquisition experiment that cut blended CAC by 38%.",
        "verifiedAt": "2026-08-05T14:22:00.000Z", "attachedAt": "2026-08-06T10:30:00.000Z" }
    ]
  }
}
```

| Status | Code |
|---|---|
| `422` | `PROOF_ATTACHMENT_LIMIT_REACHED` — more than 5 |

---

### `POST /applications/:id/proofs` → `201`

Attach a proof after applying. Applicant only.

```json
{ "proofId": "b83e4f5a-…" }
```

**Allowed only while the application is at `APPLIED` or `PROOF_REVIEW`.**

| Status | Code | When |
|---|---|---|
| `409` | `PROOF_ATTACHMENTS_FROZEN` | past `PROOF_REVIEW`. `details.currentStage` |
| `409` | `APPLICATION_ALREADY_EXISTS` | proof already attached |
| `403` | `PROOF_NOT_OWNED_BY_APPLICANT` | |
| `422` | `PROOF_NOT_ATTACHABLE` | wrong status. `details.allowedStatuses = ["VERIFIED","FEATURED"]` |

### `DELETE /applications/:id/proofs/:attachmentId` → `204`

Same freeze rule.

### Why attachments freeze

A candidate cannot swap their evidence after a company has evaluated it. Before `PROOF_REVIEW` the company has not looked; after it, the evidence set is part of the record.

### Why the snapshot

`ApplicationProof` stores `snapshotTitle`, `snapshotSummary`, `snapshotSlug` and `snapshotVerifiedAt` alongside the FK. The company therefore always sees **what was actually submitted**, even if the builder later archives the proof or it is re-verified with different content. The live proof stays linked for "view full proof", but the record is stable.

If the proof is no longer public, the company sees the snapshot with `"proofAvailable": false` — the record, without a broken link.

---

### `POST /applications/:id/withdraw` → `200`

```json
{ "reason": "Accepted another offer." }
```

Applicant only. Sets `withdrawnAt`. The application leaves the pipeline: no further stage transitions, excluded from stage counts, still visible to the company as withdrawn.

Not allowed from `HIRED` or `REJECTED` — `409 APPLICATION_TERMINAL`.

---

## 2. Builder views

### `GET /applications` → `200`

The authenticated builder's own applications. **Never anyone else's.**

| Parameter | Type | Notes |
|---|---|---|
| `stage` | enum, repeatable | |
| `outcome` | `HIRED` \| `REJECTED` | shorthand for the v2 *Outcome* page |
| `companySlug` | string | |
| `includeWithdrawn` | boolean | default `false` |
| `sort` | `createdAt` \| `stageChangedAt` | default `stageChangedAt` |

> **This one endpoint is every v2 *Career > Applications* page.** *All Applications* is no filter; *Submitted* is `stage=APPLIED`; *Proof Review*, *Qualified*, *Shortlisted*, *Assessment*, *Interview* are `stage`; *Outcome* is `outcome`.

```json
{
  "data": [
    {
      "id": "ap1a2b3c-…",
      "stage": "SHORTLISTED",
      "stageChangedAt": "2026-08-09T11:00:00.000Z",
      "createdAt": "2026-08-06T10:30:00.000Z",
      "withdrawnAt": null,
      "candidateMessage": "We'd like to move you to a technical conversation next week.",
      "opportunity": {
        "slug": "backend-engineer", "title": "Backend Engineer",
        "type": "FULL_TIME", "workMode": "HYBRID", "status": "PUBLISHED",
        "company": { "slug": "orbit-commerce", "displayName": "Orbit Commerce", "logoUrl": "https://s3.…" }
      },
      "proofCount": 2
    }
  ],
  "meta": { "nextCursor": null, "hasMore": false }
}
```

### What a builder never sees

`internalNote` · `rejectionReason` · stage-event `note` · any other applicant · the company's stage counts · the hiring manager's identity.

`candidateMessage` is a **separate column** from `internalNote`, not one column with an `isPublic` flag. A flag set wrongly leaks an internal note; a separate column cannot, because the applicant's mapper does not read it.

### `GET /applications/:id`

Serves both audiences with different projections. The applicant gets the shape above; a company member gets §3's shape. `404` for anyone else.

---

## 3. Company views

### `GET /companies/:companyId/applications` → `200`

| Parameter | Type | Notes |
|---|---|---|
| `opportunityId` | uuid | |
| `stage` | enum, repeatable | |
| `hasProofs` | boolean | the v2 *Proof Submitted* page |
| `appliedAfter` / `appliedBefore` | ISO datetime | |
| `q` | string ≥ 2 | applicant name or headline |
| `skillId` | uuid, repeatable | applicant has the skill |
| `includeWithdrawn` | boolean | default `false` |
| `sort` | `createdAt` \| `stageChangedAt` | |

> **This one endpoint is every v2 *Pipeline* page and the *Candidates* shortcuts.**
>
> | v2 page | Query |
> |---|---|
> | All Applicants | *(none)* |
> | New Applications | `stage=APPLIED&appliedAfter=<7d ago>` |
> | Proof Submitted | `hasProofs=true` |
> | Applied … Rejected (9 pages) | `stage=<STAGE>` |

```json
{
  "data": [
    {
      "id": "ap1a2b3c-…",
      "stage": "SHORTLISTED",
      "stageChangedAt": "2026-08-09T11:00:00.000Z",
      "createdAt": "2026-08-06T10:30:00.000Z",
      "withdrawnAt": null,
      "coverNote": "I've shipped two production Node services…",
      "internalNote": "Strong systems answers. Check availability before the panel.",
      "candidateMessage": "We'd like to move you to a technical conversation next week.",
      "rejectionReason": null,
      "opportunity": { "id": "op1…", "slug": "backend-engineer", "title": "Backend Engineer" },
      "applicant": {
        "username": "arjun-mehta",
        "displayName": "Arjun Mehta",
        "headline": "Backend engineer focused on reliability",
        "location": "Pune, India",
        "avatarUrl": "https://s3.…",
        "verifiedProofCount": 4
      },
      "proofs": [
        { "id": "apf1…", "proofSlug": "accessible-expense-tracker-nextjs",
          "title": "Accessible Expense Tracker in Next.js",
          "summary": "A keyboard-first personal finance product…",
          "verifiedAt": "2026-06-28T10:00:00.000Z",
          "attachedAt": "2026-08-06T10:30:00.000Z",
          "proofAvailable": true }
      ]
    }
  ],
  "meta": { "nextCursor": null, "hasMore": false }
}
```

The applicant is presented by **username and public profile fields**, not by email. A company that wants to contact a candidate does so through the platform. The applicant's email and phone are never in this response, regardless of their profile's `showEmail` setting — that setting governs their public profile, not a company's view of an application.

### `GET /companies/:companyId/applications/stage-counts` → `200`

```http
GET /api/v1/companies/c3d4e5f6-…/applications/stage-counts?opportunityId=op1a2b3c-…
```

```json
{
  "data": {
    "opportunityId": "op1a2b3c-…",
    "counts": {
      "APPLIED": 34, "PROOF_REVIEW": 12, "QUALIFIED": 8, "SHORTLISTED": 5,
      "ASSESSMENT": 3, "INTERVIEW": 2, "OFFER": 1, "HIRED": 0, "REJECTED": 21
    },
    "total": 86,
    "withdrawn": 3
  }
}
```

One `GROUP BY stage` query over the `(opportunity_id, stage)` index. **Every stage key is always present**, zero included — a client rendering nine columns should not have to guess whether a missing key means zero or an error.

Omitting `opportunityId` returns counts across the whole company.

> This is the v2 *Pipeline Snapshot* widget, and the reason list endpoints do not return totals: the one place a count is genuinely needed gets a purpose-built endpoint instead of making every list pay for `COUNT(*)`.

### `GET /applications/:id/history` → `200`

```json
{
  "data": [
    { "id": "ev3…", "fromStage": "QUALIFIED", "toStage": "SHORTLISTED",
      "actor": { "id": "u2…", "displayName": "Sana Qureshi", "role": "RECRUITER" },
      "note": "Strong systems answers in the screen.", "createdAt": "2026-08-09T11:00:00.000Z" },
    { "id": "ev2…", "fromStage": "APPLIED", "toStage": "QUALIFIED",
      "actor": { "id": "u2…", "displayName": "Sana Qureshi", "role": "RECRUITER" },
      "note": null, "createdAt": "2026-08-07T15:20:00.000Z" },
    { "id": "ev1…", "fromStage": null, "toStage": "APPLIED",
      "actor": { "id": "u9…", "displayName": "Arjun Mehta", "role": "BUILDER" },
      "note": null, "createdAt": "2026-08-06T10:30:00.000Z" }
  ]
}
```

Company members only — `note` is internal. Newest first.

A skipped transition appears as **one event with both endpoints** (`APPLIED → SHORTLISTED`), not a synthesised chain. The log records what happened, not an idealised path.

---

## 4. Pipeline actions

### `POST /applications/:id/stage` → `200`

```json
{
  "toStage": "SHORTLISTED",
  "note": "Strong systems answers in the screen.",
  "candidateMessage": "We'd like to move you to a technical conversation next week.",
  "expectedUpdatedAt": "2026-08-07T15:20:00.000Z"
}
```

| Field | Required | Notes |
|---|:-:|---|
| `toStage` | ✅ | any stage except `REJECTED` — use `/reject` |
| `note` | conditional | **required for a backward step** |
| `candidateMessage` | — | ≤ 1,000. Shown to the applicant |
| `expectedUpdatedAt` | — | optimistic concurrency token. A stale value is `409` |

#### Movement rules

| Rule | Behaviour |
|---|---|
| **Forward** | may skip any number of stages. `APPLIED → SHORTLISTED` is one event |
| **Backward** | **exactly one ordinal at a time**, `note` required, audited |
| **`HIRED`** | only from `OFFER` |
| **Terminal** | no transition out of `HIRED` or `REJECTED` |
| **Withdrawn** | no transition at all |
| **Archived opportunity** | no transition |

| Status | Code | When |
|---|---|---|
| `409` | `APPLICATION_TERMINAL` | at `HIRED` or `REJECTED` |
| `409` | `APPLICATION_BACKWARD_STEP_INVALID` | more than one ordinal back. `details.from`, `details.to`, `details.maxBackwardSteps: 1` |
| `409` | `APPLICATION_INVALID_TRANSITION` | `HIRED` from anything but `OFFER`; same-stage; withdrawn |
| `422` | `STAGE_NOTE_REQUIRED` | backward step without a note |
| `409` | `CONCURRENT_MODIFICATION` | stale `expectedUpdatedAt` |
| `403` | `APPLICATION_FORBIDDEN` | `VIEWER`, or a `HIRING_MANAGER` on an opportunity they do not manage |

Backward movement is permitted **one step at a time** because mis-clicks happen and a pipeline with no undo produces false rejections. It is not a workflow: the note is mandatory and every instance is audited.

### `POST /applications/:id/reject` → `200`

```json
{
  "reason": "Strong engineering background but the role needs deeper distributed-systems experience than the proofs demonstrate.",
  "candidateMessage": "Thank you for applying. We've decided not to move forward for this role."
}
```

`reason` is optional, ≤ 2,000 characters. **Internal — never shown to the applicant.** `candidateMessage` is optional and is what the applicant sees.

Separating them is deliberate. An honest internal reason is what makes a pipeline auditable and a hiring process improvable; sending it verbatim to a candidate is a different act requiring different words. One field with a flag would eventually leak the wrong one.

Reachable from any active stage. Terminal.

| Status | Code |
|---|---|
| `422` | `REJECTION_REASON_REQUIRED` |
| `409` | `APPLICATION_TERMINAL` |

### `PATCH /applications/:id/notes` → `200`

```json
{ "internalNote": "Reference check scheduled for Thursday." }
```

Company members only. Does not change the stage and writes no stage event; it is audited.

### `POST /applications/bulk-stage` → `200`

```json
{
  "applicationIds": ["ap1…", "ap2…", "ap3…"],
  "toStage": "PROOF_REVIEW",
  "note": null
}
```

Up to 100. **Every application must belong to the same company as the caller's membership.**

Each is evaluated independently and the response is a per-item result — a partial success, not an all-or-nothing transaction:

```json
{
  "data": {
    "succeeded": ["ap1…", "ap2…"],
    "failed": [ { "id": "ap3…", "code": "APPLICATION_TERMINAL", "message": "This application is already closed." } ]
  }
}
```

Status is `200` even with failures. All-or-nothing would mean one terminal application in a selection of ninety-nine blocks the whole batch, which is not what a recruiter selecting a page of rows wants.

Each successful item still writes its own stage event and audit entry.

---

## 5. The module seam

This is the **only** place the Proof Builder and Company modules meet. The application module never queries the `Proof` table; it calls one function:

```ts
getAttachableProof(proofId: string, ownerId: string): Promise<AttachableProof>
```

which returns `{ id, title, summary, slug, verifiedAt }` or throws — `PROOF_NOT_OWNED_BY_APPLICANT` or `PROOF_NOT_ATTACHABLE`.

Keeping the seam one function wide means the proof module can change its internals freely, and the two modules can be implemented in parallel against a single agreed signature.

### Interviews

`POST /applications/:id/interviews` takes `scheduledAt` (in the future), `durationMinutes`, `type`, and optionally `location`, `meetingUrl` (`https://` only), `instructions` and `notes`. It moves an `APPLIED`, `UNDER_REVIEW` or `SHORTLISTED` application to `INTERVIEW` in the same transaction. `PATCH` and `DELETE /applications/:id/interviews/:interviewId` change or cancel it. The applicant is notified each time something they can see changes.

`instructions` and `meetingUrl` are shown to the applicant. `notes` are **internal** and never leave the company side.

### Numbered pages and counts

`GET /companies/:companyId/applications?page=2&limit=10` returns `meta.page` and `meta.total` in place of a cursor. `q` matches the applicant's name or a skill on their profile. `stage-counts?jobStatus=PUBLISHED` counts only applications to jobs in that status (repeatable).
