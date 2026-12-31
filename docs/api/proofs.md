# API — Proofs

21 endpoints. Read [`conventions.md`](conventions.md) first.

Lifecycle: [`../workflows/proof-lifecycle.md`](../workflows/proof-lifecycle.md) · Authorization: [`../architecture/authorization.md`](../architecture/authorization.md) §4

---

## Endpoint index

| Method | Path | Auth |
|---|---|---|
| `POST` | `/proofs` | builder |
| `GET` | `/proofs` | builder (own) |
| `GET` | `/proofs/:id` | owner / reviewer / admin |
| `PATCH` | `/proofs/:id` | owner, editable states |
| `DELETE` | `/proofs/:id` | owner |
| `POST` | `/proofs/:id/files/upload-url` | owner |
| `POST` | `/proofs/:id/files/:objectId/complete` | owner |
| `POST` | `/proofs/:id/links` | owner |
| `DELETE` | `/proofs/:id/files/:fileId` | owner |
| `PATCH` | `/proofs/:id/files/order` | owner |
| `POST` | `/proofs/:id/submit` | owner |
| `POST` | `/proofs/:id/feature` | owner |
| `POST` | `/proofs/:id/unfeature` | owner |
| `POST` | `/proofs/:id/archive` | owner |
| `POST` | `/proofs/:id/restore` | owner |
| `GET` | `/proofs/:id/history` | owner / admin |
| `GET` | `/proofs/:id/analytics` | owner |
| `GET` | `/proofs/analytics/summary` | builder |
| `GET` | `/proof-templates` | any authenticated |
| `GET` | `/public/proofs` | public |
| `GET` | `/public/proofs/:slug` | public |

Reviewer endpoints (`claim`, `release`, `verify`, `request-revision`, `reject`, `queue`) are listed in §5.

---

## 1. Proof CRUD

### `POST /proofs`

Create a draft.

```json
{
  "title": "D2C Launch Campaign: 38% Lower CAC",
  "summary": "A six-week acquisition experiment that cut blended CAC by 38%.",
  "description": "A complete acquisition experiment showing the audience hypothesis, creative iterations, spend decisions, and lift across a six-week launch.",
  "skillCategoryId": "3f2a1b0c-…",
  "skillIds": ["7d6e5f4a-…", "8e7f6a5b-…"],
  "roleTitle": "Growth Marketing Lead",
  "challenge": "The team needed a repeatable acquisition motion without increasing the monthly media budget.",
  "contribution": "Owned the audience research, experiment design, channel setup, and weekly performance readout.",
  "outcome": "Reduced blended CAC by 38% while increasing qualified trial starts by 24%.",
  "timelineStart": "2026-05-01",
  "timelineEnd": "2026-06-15",
  "tools": ["Meta Ads", "GA4", "Looker Studio"],
  "templateId": null
}
```

| Field | Type | Required | Rules |
|---|---|:-:|---|
| `title` | string | ✅ | 5–160 |
| `summary` | string | ✅ | 10–280 |
| `description` | string | ✅ | ≥ 50, ≤ 10,000, Markdown, **no HTML** |
| `skillCategoryId` | uuid | ✅ | must exist and be active |
| `skillIds` | uuid[] | ✅ | 1–12, all active |
| `roleTitle` | string | — | ≤ 120 |
| `challenge`, `contribution`, `outcome` | string | — | ≤ 4,000 each, Markdown |
| `timelineStart` / `timelineEnd` | date | — | `end ≥ start` |
| `tools` | string[] | — | ≤ 20 items, ≤ 60 chars each |
| `templateId` | uuid | — | pre-fills prompts client-side |

**`skillCategoryId` is required and chosen by the builder.** The old code never asked: it silently defaulted to the first enrolled program's category, else `"programming"`.

#### Response `201`

```json
{
  "data": {
    "id": "9f1c8b2e-…",
    "slug": "d2c-launch-campaign-38-lower-cac",
    "title": "D2C Launch Campaign: 38% Lower CAC",
    "summary": "A six-week acquisition experiment that cut blended CAC by 38%.",
    "description": "A complete acquisition experiment…",
    "status": "DRAFT",
    "skillCategory": { "id": "3f2a1b0c-…", "slug": "marketing", "name": "Marketing" },
    "skills": [
      { "id": "7d6e5f4a-…", "slug": "campaign-strategy", "name": "Campaign Strategy" },
      { "id": "8e7f6a5b-…", "slug": "paid-media", "name": "Paid Media" }
    ],
    "roleTitle": "Growth Marketing Lead",
    "challenge": "The team needed a repeatable acquisition motion…",
    "contribution": "Owned the audience research…",
    "outcome": "Reduced blended CAC by 38%…",
    "timelineStart": "2026-05-01",
    "timelineEnd": "2026-06-15",
    "tools": ["Meta Ads", "GA4", "Looker Studio"],
    "evidence": [],
    "createdAt": "2026-08-06T10:30:00.000Z",
    "updatedAt": "2026-08-06T10:30:00.000Z",
    "submittedAt": null,
    "verifiedAt": null,
    "latestReview": null,
    "metrics": { "views": 0, "saves": 0 }
  }
}
```

| Status | Code |
|---|---|
| `422` | `VALIDATION_FAILED` |
| `422` | `REFERENCED_ENTITY_NOT_FOUND` — unknown or inactive skill/category |
| `409` | `PROOF_SLUG_TAKEN` — after 5 suffix attempts |

---

### `GET /proofs`

The authenticated builder's own proofs. **Never returns anyone else's.**

| Parameter | Type | Default |
|---|---|---|
| `status` | `ProofStatus`, repeatable | all |
| `skillCategoryId` | uuid | — |
| `skillId` | uuid | — |
| `q` | string ≥ 2 | — |
| `sort` | `createdAt` \| `updatedAt` \| `verifiedAt` \| `views` | `createdAt` |
| `order` | `asc` \| `desc` | `desc` |
| `limit` | 1–100 | 20 |
| `cursor` | string | — |

```http
GET /api/v1/proofs?status=VERIFIED&status=FEATURED&sort=verifiedAt&limit=20
```

```json
{
  "data": [ { "id": "9f1c8b2e-…", "status": "FEATURED" } ],
  "meta": { "nextCursor": "MjAyNi0wOC0wMVQxMDowMDowMFp8OWYxYw", "hasMore": true }
}
```

> The v2 nav pages *Draft Proofs*, *Under Review*, *Verified Proofs*, *Featured Proofs* and *Archived Proofs* are all this endpoint with a `status` filter. There are no per-status resources.
>
> The old UI's filter dropdown offered `All / Draft / Under Review / Changes Requested / Published` — three of which did not match any status the system wrote, so a just-submitted proof vanished from every non-`All` view.

---

### `GET /proofs/:id`

Full proof including `latestReview` and evidence with signed URLs.

| Status | Code | When |
|---|---|---|
| `404` | `PROOF_NOT_FOUND` | absent, or the caller is not entitled to know it exists |

A stranger requesting a draft gets `404`, not `403`.

---

### `PATCH /proofs/:id`

Any subset of the create fields. Same validation.

**Only in `DRAFT` or `REVISION_REQUESTED`.**

| Status | Code | When |
|---|---|---|
| `409` | `PROOF_NOT_EDITABLE` | any other status; `details.currentStatus` names it |
| `403` | `PROOF_FORBIDDEN` | not the owner |

`slug` is never accepted; it is derived from `title` while the proof is unverified, and frozen at `VERIFIED`.

---

### `DELETE /proofs/:id` → `204`

Any status. Cascades to evidence rows. Its files are removed from storage after the commit, except those a company still has in a copy it was sent.

| Status | Code | When |
|---|---|---|
| `404` | `PROOF_NOT_FOUND` | no such proof, or not the owner |

Applications and challenge entries keep their snapshot. Such an application reports `proofAvailable: false`.

---

## 2. Evidence

Upload mechanics: [`files.md`](files.md). Limits: 25 MB per file, 100 MB per proof, 20 evidence items total (files + links).

### `POST /proofs/:id/files/upload-url`

```json
{ "filename": "campaign-case-study.pdf", "mimeType": "application/pdf", "sizeBytes": 6710886 }
```

```json
{
  "data": {
    "objectId": "e5f6a7b8-…",
    "uploadUrl": "https://s3.…/proofs/9f1c8b2e-…/evidence/e5f6a7b8-….pdf?X-Amz-Signature=…",
    "expiresAt": "2026-08-06T11:00:00.000Z",
    "requiredHeaders": { "Content-Type": "application/pdf" }
  }
}
```

| Status | Code |
|---|---|
| `409` | `PROOF_NOT_EDITABLE` |
| `422` | `FILE_TYPE_NOT_ALLOWED` — `details.allowed` lists the MIME allowlist |
| `413` | `FILE_TOO_LARGE` |
| `422` | `PROOF_STORAGE_QUOTA_EXCEEDED` — `details.currentBytes`, `details.limitBytes` |
| `422` | `PROOF_EVIDENCE_LIMIT_REACHED` |

### `POST /proofs/:id/files/:objectId/complete` → `201`

Server-side `HEAD` plus magic-byte inspection, then the file becomes evidence.

```json
{
  "data": {
    "id": "f6a7b8c9-…",
    "kind": "FILE",
    "originalName": "campaign-case-study.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 6710886,
    "url": "https://s3.…?X-Amz-Signature=…",
    "sortOrder": 0
  }
}
```

| Status | Code | When |
|---|---|---|
| `422` | `FILE_CONTENT_MISMATCH` | magic bytes contradict the declared type |
| `409` | `UPLOAD_NOT_COMPLETED` | nothing was PUT to the presigned URL |

This is the check the old system had nowhere. A `.exe` renamed to `.pdf` passes the presign and fails here.

### `POST /proofs/:id/links` → `201`

```json
{ "url": "https://github.com/aisha/d2c-campaign", "label": "Campaign repository" }
```

`url` must be `https`. `http:`, `javascript:`, `data:` and `file:` are rejected — these render as anchors on public pages.

### `DELETE /proofs/:id/files/:fileId` → `204`

Editable states only. Deletes the storage object for a `FILE`.

### `PATCH /proofs/:id/files/order` → `200`

```json
{ "fileIds": ["f6a7b8c9-…", "a7b8c9d0-…", "b8c9d0e1-…"] }
```

Must contain **every** evidence ID for the proof exactly once; a partial list is `422`.

---

## 3. Lifecycle — builder actions

### `POST /proofs/:id/submit` → `200`

`DRAFT` or `REVISION_REQUESTED` → `SUBMITTED`. Sets `submittedAt`, increments `submitCount`, appends a status event.

#### Submission gate — `422 PROOF_TRANSITION_BLOCKED`

```json
{
  "error": {
    "code": "PROOF_TRANSITION_BLOCKED",
    "message": "This proof is not ready to submit.",
    "details": {
      "unmet": [
        { "field": "description", "rule": "minLength", "expected": 50, "actual": 23 },
        { "field": "evidence", "rule": "minItems", "expected": 1, "actual": 0 }
      ]
    }
  }
}
```

**Every** unmet condition is returned, not the first. A three-round-trip submit is a bad submit form.

| Status | Code | When |
|---|---|---|
| `409` | `PROOF_INVALID_TRANSITION` | wrong current status. `details.allowedFrom` lists the legal ones |

> The old `submitProofForReview()` did **no status check at all** — a crafted call could revert a verified proof to pending.

### `POST /proofs/:id/feature` → `200`

`VERIFIED` → `FEATURED`. Maximum 6.

```json
{ "error": { "code": "PROOF_FEATURED_LIMIT_REACHED",
  "details": { "limit": 6, "current": 6 } } }
```

### `POST /proofs/:id/unfeature` → `200`

`FEATURED` → `VERIFIED`.

### `POST /proofs/:id/archive` → `200`

From `VERIFIED`, `FEATURED` or `REJECTED`. Immediately removed from public listings. **Evidence is retained** — archived means hidden, not deleted.

### `POST /proofs/:id/restore` → `200`

`ARCHIVED` → the pre-archive status, read from the most recent pre-archive `ProofStatusEvent`. No `previousStatus` column exists; the log is the source of truth.

If restoring to `FEATURED` would exceed the limit, the proof restores to `VERIFIED` and the response includes `meta.downgradedFromFeatured: true`. Failing the restore because a slot is full would be worse.

### `GET /proofs/:id/history` → `200`

```json
{
  "data": [
    { "id": "…", "fromStatus": "UNDER_REVIEW", "toStatus": "VERIFIED",
      "actor": { "id": "…", "displayName": "Priya Menon", "role": "MENTOR" },
      "reason": null, "createdAt": "2026-08-05T14:22:00.000Z" },
    { "id": "…", "fromStatus": "SUBMITTED", "toStatus": "UNDER_REVIEW",
      "actor": { "id": "…", "displayName": "Priya Menon", "role": "MENTOR" },
      "reason": null, "createdAt": "2026-08-05T09:10:00.000Z" }
  ]
}
```

Owner and admin only. Newest first.

---

## 4. Analytics

### `GET /proofs/:id/analytics` → `200`

```json
{
  "data": {
    "proofId": "9f1c8b2e-…",
    "views": { "total": 1842, "last7Days": 96, "last30Days": 412 },
    "saves": { "total": 126 },
    "viewsByDay": [ { "date": "2026-08-01", "views": 14 }, { "date": "2026-08-02", "views": 22 } ],
    "lastViewedAt": "2026-08-06T09:12:00.000Z"
  }
}
```

Owner only. `viewsByDay` covers the last 30 days.

### `GET /proofs/analytics/summary` → `200`

```json
{
  "data": {
    "totals": { "all": 12, "draft": 2, "submitted": 1, "underReview": 1,
                "verified": 5, "revisionRequested": 1, "rejected": 1,
                "featured": 3, "archived": 1 },
    "verificationRate": 0.71,
    "views": { "total": 4210, "last30Days": 890 },
    "saves": { "total": 302 },
    "topProofs": [ { "id": "9f1c8b2e-…", "title": "D2C Launch Campaign…", "views": 1842 } ]
  }
}
```

`verificationRate` = proofs ever verified ÷ proofs ever submitted. `null` when nothing has been submitted — not `0`, which would read as "everything failed".

> This is the v2 *Proof Analytics* page: "views, saves, and verification-rate performance".

---

## 5. Reviewer endpoints

`MENTOR` or `ADMIN`. Listed here because the transitions belong to the proof module — the reviewer's *queue management, SLA and workload* belong to a future Mentor module. See [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-05.

### `GET /review/proofs/queue` → `200`

Unclaimed `SUBMITTED` proofs, oldest first. Filters: `skillCategoryId`, `skillId`. Cursor-paginated.

```json
{
  "data": [
    { "id": "9f1c8b2e-…", "title": "Inventory Forecasting Dashboard",
      "summary": "…", "skillCategory": { "slug": "finance", "name": "Finance" },
      "owner": { "id": "…", "displayName": "Nisha Iyer", "username": "nisha-iyer" },
      "submittedAt": "2026-08-04T11:00:00.000Z", "submitCount": 2,
      "evidenceCount": 3 }
  ],
  "meta": { "nextCursor": null, "hasMore": false }
}
```

> **A mentor sees `SUBMITTED` proofs and proofs they have claimed. Nothing else.** The old Firestore rule granted bare `isMentor()` on the proofs read, so every mentor could read every proof, including other builders' drafts. That is not ported.

### `POST /review/proofs/:id/claim` → `200`

`SUBMITTED` → `UNDER_REVIEW`. Sets `reviewerId` and `claimedAt`.

Implemented as a conditional update (`WHERE id = ? AND status = 'SUBMITTED'`); zero rows affected means someone else won the race.

| Status | Code |
|---|---|
| `409` | `PROOF_ALREADY_CLAIMED` — `details.claimedBy` names the reviewer |

### `POST /review/proofs/:id/release` → `200`

`UNDER_REVIEW` → `SUBMITTED`. Clears the claim. Claiming reviewer or admin.

### `POST /review/proofs/:id/verify` → `200`

```json
{ "reason": "Clear experiment design and the outcome is evidenced end to end." }
```

`reason` optional. Sets `verifiedAt`, freezes `slug`, makes the proof public, writes a `ProofReview`.

### `POST /review/proofs/:id/request-revision` → `200`

```json
{ "reason": "The outcome section states a 38% CAC reduction but no evidence item shows the before figure. Please attach the baseline report." }
```

`reason` **required, ≥ 20 characters**. A one-word revision request is not actionable.

| Status | Code |
|---|---|
| `422` | `REVIEW_REASON_REQUIRED` |

### `POST /review/proofs/:id/reject` → `200`

Same shape, same requirement. **Terminal** — no cooldown-then-redraft path. A rejected proof is archived and a new one created if the builder wants to try again, which keeps the audit trail honest.

### `POST /review/proofs/:id/decision` — not provided

There is no generic decision endpoint taking a `decision` field. Three named endpoints with three different guards, three different audit actions, and three different reason requirements are clearer and harder to misuse than one endpoint with a switch.

---

## 6. Templates

### `GET /proof-templates` → `200`

```json
{
  "data": [
    {
      "id": "d0e1f2a3-…",
      "slug": "project-write-up",
      "name": "Project Write-up",
      "description": "Best for a delivered project with a measurable result.",
      "prompts": [
        { "field": "challenge",    "prompt": "What problem were you solving?",   "hint": "Two or three sentences of context." },
        { "field": "contribution", "prompt": "What did you personally do?",      "hint": "Be specific about your own work." },
        { "field": "outcome",      "prompt": "What changed as a result?",        "hint": "A number is stronger than an adjective." }
      ],
      "evidenceChecklist": ["A link to the live work or repository", "A short write-up or deck", "Any before/after data"]
    }
  ]
}
```

Three are seeded: `project-write-up`, `case-study`, `code-sample`.

Templates are read-only to builders; admin CRUD is deferred to the Content Management module. A template shapes the *create* form; the resulting proof is an ordinary proof.

---

## 7. Public

### `GET /public/proofs` → `200`

The directory. `VERIFIED` and `FEATURED` only, from `ACTIVE` owners.

| Parameter | Type |
|---|---|
| `skillCategorySlug` | string |
| `skillSlug` | string, repeatable |
| `q` | string ≥ 2 — trigram over title |
| `verifiedAfter` / `verifiedBefore` | ISO date |
| `sort` | `verifiedAt` \| `views` |
| `limit`, `cursor` | see conventions |

### `GET /public/proofs/:slug` → `200`

```json
{
  "data": {
    "slug": "d2c-launch-campaign-38-lower-cac",
    "title": "D2C Launch Campaign: 38% Lower CAC",
    "summary": "A six-week acquisition experiment that cut blended CAC by 38%.",
    "description": "A complete acquisition experiment…",
    "roleTitle": "Growth Marketing Lead",
    "challenge": "…", "contribution": "…", "outcome": "…",
    "timelineStart": "2026-05-01", "timelineEnd": "2026-06-15",
    "tools": ["Meta Ads", "GA4", "Looker Studio"],
    "skillCategory": { "slug": "marketing", "name": "Marketing" },
    "skills": [ { "slug": "campaign-strategy", "name": "Campaign Strategy" } ],
    "evidence": [
      { "kind": "FILE", "originalName": "campaign-case-study.pdf",
        "mimeType": "application/pdf", "sizeBytes": 6710886,
        "url": "https://s3.…?X-Amz-Signature=…", "sortOrder": 0 },
      { "kind": "LINK", "url": "https://github.com/aisha/d2c-campaign",
        "label": "Campaign repository", "sortOrder": 1 }
    ],
    "verifiedAt": "2026-08-05T14:22:00.000Z",
    "isFeatured": true,
    "author": {
      "username": "aisha-khan",
      "displayName": "Aisha Khan",
      "headline": "Growth marketer turning experiments into repeatable systems",
      "avatarUrl": "https://s3.…?X-Amz-Signature=…"
    },
    "metrics": { "views": 1842 }
  }
}
```

Anything else — `DRAFT`, `REJECTED`, `ARCHIVED`, a suspended owner — is `404`.

#### Never present in a public response

`id` · `ownerId` · `status` · reviewer notes · `latestReview` · rejection reasons · storage keys · `submittedAt` · `submitCount` · save counts · the author's email or phone.

`isFeatured` is a derived boolean rather than the raw `status`, so the public surface does not need to know that `FEATURED` and `VERIFIED` are distinct states.

This response is built by a mapper that **constructs a new object from an explicit field list** — it never spreads the entity and never deletes keys — and is guarded by a test asserting its exact key set. A field added to the model cannot leak by default.

### `POST /public/proofs/:slug/view` → `204`

Records a view. Optional auth, rate limited 60/min per IP.

Deduplicated on `(proofId, viewerHash, day)`; `viewerHash` is `SHA-256(userId ?? ip + rotating salt)` — **no raw IP is stored**. The same viewer refreshing fifty times adds one view. Owner views are excluded.

### `POST /proofs/:id/save` → `204` · `DELETE /proofs/:id/save` → `204`

Bookmark a public proof. Authenticated. Idempotent via a composite primary key. Owners cannot save their own proof.

> Together these replace `proof.likes` — an integer that, under the old Firestore rules, **any signed-in user could set to any value, unlimited times**. Counts are now derived from rows, never stored as a writable field.
