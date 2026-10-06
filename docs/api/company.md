# API — Company

24 endpoints. Read [`conventions.md`](conventions.md) first.

Authorization matrix: [`../architecture/authorization.md`](../architecture/authorization.md) §5

---

## Endpoint index

| Method | Path | Minimum role |
|---|---|---|
| `POST` | `/companies` | authenticated |
| `GET` | `/companies` | authenticated (own memberships) |
| `GET` | `/companies/:id` | `VIEWER` |
| `PATCH` | `/companies/:id` | `ADMIN` |
| `DELETE` | `/companies/:id` | `OWNER` |
| `POST` | `/companies/:id/logo/upload-url` | `ADMIN` |
| `PATCH` | `/companies/:id/career-page` | `ADMIN` |
| `GET` | `/companies/:id/offices` | `VIEWER` |
| `POST` | `/companies/:id/offices` | `ADMIN` |
| `PATCH` | `/companies/:id/offices/:officeId` | `ADMIN` |
| `DELETE` | `/companies/:id/offices/:officeId` | `ADMIN` |
| `GET` | `/companies/:id/members` | `VIEWER` |
| `PATCH` | `/companies/:id/members/:memberId` | `ADMIN` |
| `DELETE` | `/companies/:id/members/:memberId` | `ADMIN` |
| `POST` | `/companies/:id/transfer-ownership` | `OWNER` |
| `GET` | `/companies/:id/invites` | `ADMIN` |
| `POST` | `/companies/:id/invites` | `ADMIN` |
| `DELETE` | `/companies/:id/invites/:inviteId` | `ADMIN` |
| `POST` | `/invites/accept` | authenticated |
| `GET` | `/invites/:token` | public |
| `POST` | `/companies/:id/verification/submit` | `ADMIN` |
| `GET` | `/companies/:id/verification` | `ADMIN` |
| `POST` | `/admin/companies/:id/verification/approve` | platform `ADMIN` |
| `POST` | `/admin/companies/:id/verification/reject` | platform `ADMIN` |
| `POST` | `/admin/companies/:id/suspend` | platform `ADMIN` |
| `POST` | `/admin/companies/:id/reinstate` | platform `ADMIN` |
| `GET` | `/admin/companies` | platform `ADMIN` |
| `GET` | `/public/companies/:slug` | public |

---

## 1. Company

### `POST /companies` → `201`

The creator becomes `OWNER`. A user may create and belong to several companies.

```json
{
  "legalName": "Orbit Commerce Private Limited",
  "displayName": "Orbit Commerce",
  "description": "We hire through published proof instead of self-reported resumes.",
  "industry": "RETAIL",
  "sizeBand": "SIZE_51_200",
  "website": "https://orbitcommerce.example.com",
  "foundedYear": 2019
}
```

| Field | Required | Rules |
|---|:-:|---|
| `legalName` | ✅ | 2–200 |
| `displayName` | ✅ | 2–120 |
| `description` | — | ≤ 4,000, Markdown, no HTML |
| `industry` | — | `Industry` enum |
| `sizeBand` | — | `CompanySizeBand` enum |
| `website` | — | `https` only |
| `foundedYear` | — | 1800 … current year |

Side effects in one transaction: the company is created at `verificationStatus = UNVERIFIED`, `slug` is derived from `displayName`, a `CompanyMember` row is created with role `OWNER`, and an audit entry is written.

If the caller's platform role is `BUILDER`, it is promoted to `COMPANY_USER`. A `MENTOR`, `PARTNER` or `ADMIN` role is left alone.

```json
{
  "data": {
    "id": "c3d4e5f6-…",
    "slug": "orbit-commerce",
    "legalName": "Orbit Commerce Private Limited",
    "displayName": "Orbit Commerce",
    "description": "We hire through published proof…",
    "industry": "RETAIL",
    "sizeBand": "SIZE_51_200",
    "website": "https://orbitcommerce.example.com",
    "foundedYear": 2019,
    "logoUrl": null,
    "brandColor": null,
    "careerHeadline": null,
    "careerAbout": null,
    "isCareerPageLive": false,
    "verificationStatus": "UNVERIFIED",
    "verifiedAt": null,
    "isSuspended": false,
    "createdAt": "2026-08-06T10:30:00.000Z",
    "updatedAt": "2026-08-06T10:30:00.000Z",
    "memberCount": 1,
    "yourRole": "OWNER"
  }
}
```

| Status | Code |
|---|---|
| `409` | `COMPANY_SLUG_TAKEN` — after 5 suffix attempts |
| `422` | `VALIDATION_FAILED` |

---

### `GET /companies` → `200`

Companies the caller belongs to. Not a directory — `/admin/companies` is the directory.

### `GET /companies/:id` → `200`

Same shape as create, with `yourRole`.

### `PATCH /companies/:id` → `200`

Any subset of the create fields, plus `brandColor` (hex `#rrggbb`).

`slug` follows `displayName` **until the company first publishes an opportunity**, then freezes — public listing URLs reference it.

| Status | Code |
|---|---|
| `409` | `COMPANY_SLUG_IMMUTABLE` — `details.reason = "has_published_opportunities"` |

### `DELETE /companies/:id` → `204`

`OWNER` only. Refused while any opportunity has a non-terminal application — that data belongs to the applicants as much as to the company.

| Status | Code |
|---|---|
| `409` | `COMPANY_HAS_ACTIVE_APPLICATIONS` — `details.activeApplications` |

---

## 2. Branding and career page

### `POST /companies/:id/logo/upload-url` → `200`

`image/png`, `image/jpeg`, `image/webp`. Max 2 MB, min 128×128. Two-step presign/complete — see [`files.md`](files.md). Replaces and deletes the previous logo.

### `PATCH /companies/:id/career-page` → `200`

```json
{
  "careerHeadline": "Build your proof with us",
  "careerAbout": "We hire on evidence. Every role here starts with real work.",
  "isCareerPageLive": true
}
```

`isCareerPageLive: true` is accepted at any verification status but has **no public effect until the company is `VERIFIED` and not suspended**. Storing intent separately from eligibility means verification approval makes the page live without a second action.

---

## 3. Offices

### `POST /companies/:id/offices` → `201`

```json
{
  "label": "Bengaluru HQ",
  "addressLine1": "42 Indiranagar 100ft Road",
  "addressLine2": null,
  "city": "Bengaluru",
  "region": "Karnataka",
  "postalCode": "560038",
  "country": "IN",
  "isPrimary": true
}
```

`country` is ISO 3166-1 alpha-2. Maximum 50 offices.

Setting `isPrimary: true` **demotes the existing primary in the same transaction**. A partial unique index makes two primaries impossible; the demotion is what makes the endpoint usable rather than an error.

### `DELETE /companies/:id/offices/:officeId` → `204`

| Status | Code | When |
|---|---|---|
| `409` | `OFFICE_IN_USE` | referenced by an opportunity. `details.opportunityCount` |

---

## 4. Team

### `GET /companies/:id/members` → `200`

```json
{
  "data": [
    { "id": "m1a2b3c4-…", "role": "OWNER", "status": "ACTIVE",
      "joinedAt": "2026-07-01T08:00:00.000Z",
      "user": { "id": "u1…", "displayName": "Ravi Kulkarni", "email": "ravi@orbitcommerce.example.com" } },
    { "id": "m2b3c4d5-…", "role": "RECRUITER", "status": "ACTIVE",
      "joinedAt": "2026-07-14T09:30:00.000Z",
      "user": { "id": "u2…", "displayName": "Sana Qureshi", "email": "sana@orbitcommerce.example.com" } }
  ]
}
```

Filters: `role`, `status` (default `ACTIVE`).

> The v2 *Recruiters* page is this endpoint with `?role=RECRUITER`. Recruiters are not a separate resource.

### `PATCH /companies/:id/members/:memberId` → `200`

```json
{ "role": "HIRING_MANAGER" }
```

| Status | Code | When |
|---|---|---|
| `403` | `CANNOT_GRANT_OWNER` | an `ADMIN` attempting to grant or revoke `OWNER` |
| `409` | `LAST_OWNER_CANNOT_BE_REMOVED` | demoting the only owner |

Use `/transfer-ownership` to change owner; this endpoint never can.

### `DELETE /companies/:id/members/:memberId` → `204`

Soft delete — `status = REMOVED`. The row is retained so `ApplicationStageEvent.actorId` history survives.

| Status | Code |
|---|---|
| `409` | `LAST_OWNER_CANNOT_BE_REMOVED` |

Removal takes effect on the removed member's **next request**, not at their next token refresh, because memberships are loaded per request rather than embedded in the JWT.

### `POST /companies/:id/transfer-ownership` → `200`

```json
{ "toUserId": "u2…" }
```

One transaction: the target becomes `OWNER`, the caller becomes `ADMIN`. The partial unique index never observes two owners.

| Status | Code | When |
|---|---|---|
| `404` | `MEMBER_NOT_FOUND` | target is not an active member |
| `422` | `VALIDATION_FAILED` | target is the caller |

---

## 5. Invitations

### `POST /companies/:id/invites` → `201`

```json
{ "email": "arjun@example.com", "role": "RECRUITER" }
```

`role` may not be `OWNER`. Valid for 7 days. Only the token **hash** is stored; the plaintext appears once, in the email.

```json
{
  "data": {
    "id": "i1a2b3c4-…",
    "email": "arjun@example.com",
    "role": "RECRUITER",
    "status": "PENDING",
    "expiresAt": "2026-08-13T10:30:00.000Z",
    "createdAt": "2026-08-06T10:30:00.000Z",
    "invitedBy": { "id": "u1…", "displayName": "Ravi Kulkarni" }
  }
}
```

| Status | Code | When |
|---|---|---|
| `409` | `MEMBER_ALREADY_EXISTS` | already an active member |
| `409` | `INVITE_ALREADY_PENDING` | a live invitation exists for that email |
| `403` | `CANNOT_GRANT_OWNER` | `role: "OWNER"` |
| `429` | `RATE_LIMITED` | > 50 per hour per company |

### `GET /invites/:token` → `200`

Public preview, so the invitee sees what they are joining before authenticating.

```json
{
  "data": {
    "company": { "displayName": "Orbit Commerce", "slug": "orbit-commerce", "logoUrl": "https://…" },
    "role": "RECRUITER",
    "email": "arjun@example.com",
    "expiresAt": "2026-08-13T10:30:00.000Z",
    "requiresRegistration": true
  }
}
```

`requiresRegistration` tells the client whether to show sign-up or sign-in.

**No company ID, no member list, no internal identifiers** — the token is a bearer credential that may be forwarded, so the preview is minimal.

| Status | Code |
|---|---|
| `404` | `INVITE_NOT_FOUND` |
| `410` | `INVITE_EXPIRED` / `INVITE_ALREADY_ACCEPTED` |

### `POST /invites/accept` → `201`

Authenticated.

```json
{ "token": "iT8kL2mN5pQ9wX3yZ6aB1cD4eF7gH0jK" }
```

The authenticated user's email **must match** the invited email. A forwarded invitation cannot be redeemed by someone else.

One transaction: the invitation is marked `ACCEPTED`, the `CompanyMember` row is created, and a `BUILDER` platform role is promoted to `COMPANY_USER`.

| Status | Code | When |
|---|---|---|
| `403` | `INVITE_EMAIL_MISMATCH` | authenticated email ≠ invited email |
| `410` | `INVITE_EXPIRED` / `INVITE_ALREADY_ACCEPTED` | |
| `409` | `MEMBER_ALREADY_EXISTS` | joined by another route meanwhile |

### `DELETE /companies/:id/invites/:inviteId` → `204`

Revoke. Terminal — reinviting creates a new invitation.

---

## 6. Verification

### `POST /companies/:id/verification/submit` → `200`

```json
{ "documentObjectIds": ["do1…", "do2…"], "note": "Certificate of incorporation and GST registration." }
```

`UNVERIFIED` or `REJECTED` → `PENDING`.

#### Prerequisites — `422 COMPANY_VERIFICATION_INCOMPLETE`

```json
{
  "error": {
    "code": "COMPANY_VERIFICATION_INCOMPLETE",
    "message": "This company is not ready to submit for verification.",
    "details": { "unmet": ["website", "offices"] }
  }
}
```

Required: `legalName`, `website`, ≥ 1 office, ≥ 1 document. **All** unmet prerequisites are returned at once.

| Status | Code | When |
|---|---|---|
| `409` | `COMPANY_VERIFICATION_NOT_SUBMITTABLE` | already `PENDING` or `VERIFIED` |

### `GET /companies/:id/verification` → `200`

```json
{
  "data": {
    "status": "PENDING",
    "submittedAt": "2026-08-06T10:30:00.000Z",
    "reviewedAt": null,
    "reason": null,
    "documents": [
      { "id": "vd1…", "label": "Certificate of incorporation",
        "originalName": "coi.pdf", "sizeBytes": 482304,
        "url": "https://s3.…?X-Amz-Signature=…", "uploadedAt": "2026-08-06T10:25:00.000Z" }
    ]
  }
}
```

Company `ADMIN`/`OWNER` and platform admin only. Document URLs have a 5-minute TTL.

---

## 7. Platform administration

All under `/admin`, all platform `ADMIN` only. **No company role reaches these, including `OWNER`** — a self-verifiable status carries no signal.

### `POST /admin/companies/:id/verification/approve` → `200`

```json
{ "note": "Incorporation certificate and GST registration confirmed." }
```

`PENDING` → `VERIFIED`, sets `verifiedAt`, writes an audit entry. The company can now publish opportunities, and its career page goes live if `isCareerPageLive` was already set.

### `POST /admin/companies/:id/verification/reject` → `200`

```json
{ "reason": "The uploaded incorporation certificate does not match the legal name provided. Please upload a document for Orbit Commerce Private Limited." }
```

`reason` **required, ≥ 20 characters**, and is shown to the company. A rejection the company cannot act on wastes both sides' time.

| Status | Code |
|---|---|
| `422` | `VERIFICATION_REASON_REQUIRED` |

### `POST /admin/companies/:id/suspend` → `200`

```json
{ "reason": "Multiple reports of misleading job descriptions." }
```

Sets `isSuspended`, `suspendedAt`, `suspensionReason`.

**Effect is immediate and requires no per-record write.** Every published opportunity disappears from public listings and the career page goes dark, because public queries join on `company.isSuspended = false`. `verificationStatus` is untouched — a suspension is reversible without re-verifying.

The company retains dashboard access and can work its existing pipeline. Suspension stops them reaching *new* candidates; it does not strand candidates already mid-process.

### `POST /admin/companies/:id/reinstate` → `200`

Clears the suspension. Every previously published opportunity is publicly visible again — again with no per-record write.

### `GET /admin/companies` → `200`

The directory.

| Parameter | Type |
|---|---|
| `verificationStatus` | enum, repeatable |
| `isSuspended` | boolean |
| `industry` | enum |
| `q` | string ≥ 2 — trigram over `displayName` and `legalName` |
| `sort` | `createdAt` \| `displayName` \| `verifiedAt` |
| `limit`, `cursor` | see conventions |

```json
{
  "data": [
    { "id": "c3d4e5f6-…", "slug": "orbit-commerce", "displayName": "Orbit Commerce",
      "legalName": "Orbit Commerce Private Limited", "industry": "RETAIL",
      "verificationStatus": "PENDING", "isSuspended": false,
      "createdAt": "2026-08-06T10:30:00.000Z",
      "counts": { "members": 4, "opportunities": 3, "publishedOpportunities": 2, "applications": 41 },
      "owner": { "id": "u1…", "displayName": "Ravi Kulkarni", "email": "ravi@orbitcommerce.example.com" } }
  ],
  "meta": { "nextCursor": null, "hasMore": false }
}
```

> The v2 Super Admin pages *All Companies* and *Pending / Verified* are this one endpoint with a `verificationStatus` filter.

---

## 8. Public

### `GET /public/companies/:slug` → `200`

The career page. Requires **all three**: `verificationStatus = VERIFIED`, `isSuspended = false`, `isCareerPageLive = true`. Anything else is `404`.

```json
{
  "data": {
    "slug": "orbit-commerce",
    "displayName": "Orbit Commerce",
    "description": "We hire through published proof…",
    "industry": "RETAIL",
    "sizeBand": "SIZE_51_200",
    "website": "https://orbitcommerce.example.com",
    "foundedYear": 2019,
    "logoUrl": "https://s3.…?X-Amz-Signature=…",
    "brandColor": "#72a8ff",
    "careerHeadline": "Build your proof with us",
    "careerAbout": "We hire on evidence. Every role here starts with real work.",
    "isVerified": true,
    "offices": [ { "label": "Bengaluru HQ", "city": "Bengaluru", "region": "Karnataka", "country": "IN" } ],
    "openOpportunities": [
      { "slug": "backend-engineer", "title": "Backend Engineer", "type": "FULL_TIME",
        "workMode": "HYBRID", "experienceLevel": "MID",
        "location": { "city": "Bengaluru", "country": "IN" },
        "publishedAt": "2026-08-01T09:00:00.000Z" }
    ]
  }
}
```

#### Never present

`id` · `legalName` · `verificationStatus` (only the derived `isVerified: true`) · `isSuspended` · member list · member emails · verification documents · office street addresses · draft or closed opportunities.

Offices expose city, region and country only. A full street address on a public page is an unnecessary disclosure, and the city is what a candidate actually needs.
