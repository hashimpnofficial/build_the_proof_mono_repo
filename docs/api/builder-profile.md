# API — Builder Profile

14 endpoints. Read [`conventions.md`](conventions.md) first.

---

## Endpoint index

| Method | Path | Auth |
|---|---|---|
| `POST` | `/builder-profile` | builder |
| `GET` | `/builder-profile` | owner |
| `PATCH` | `/builder-profile` | owner |
| `GET` | `/builder-profile/strength` | owner |
| `PUT` | `/builder-profile/skills` | owner |
| `POST` | `/builder-profile/experience` | owner |
| `PATCH` | `/builder-profile/experience/:id` | owner |
| `DELETE` | `/builder-profile/experience/:id` | owner |
| `POST` | `/builder-profile/education` | owner |
| `PATCH` | `/builder-profile/education/:id` | owner |
| `DELETE` | `/builder-profile/education/:id` | owner |
| `PUT` | `/builder-profile/social-links` | owner |
| `POST` | `/builder-profile/avatar/upload-url` | owner |
| `POST` | `/builder-profile/resume/upload-url` | owner |
| `GET` | `/builder-profile/resume` | owner / admin |
| `DELETE` | `/builder-profile/resume` | owner |
| `GET` | `/public/builders/:username` | public |
| `GET` | `/public/builders/:username/proofs` | public |

---

## 1. Profile

### `POST /builder-profile` → `201`

Create the profile. One per user; a second attempt is `409`.

```json
{
  "username": "aisha-khan",
  "headline": "Growth marketer turning experiments into repeatable systems",
  "bio": "I build evidence-led growth programs for consumer brands and document the decisions behind every result.",
  "location": "Bengaluru, India",
  "availability": "Open to growth roles",
  "pronouns": "she/her",
  "websiteUrl": "https://aishakhan.example.com",
  "visibility": "PUBLIC"
}
```

| Field | Required | Rules |
|---|:-:|---|
| `username` | ✅ | 3–40, `^[a-z0-9]+(?:-[a-z0-9]+)*$`, globally unique, case-insensitive |
| `headline` | — | ≤ 160 |
| `bio` | — | ≤ 2,000, Markdown, **no HTML** |
| `location` | — | ≤ 120 |
| `availability` | — | ≤ 120 |
| `pronouns` | — | ≤ 40 |
| `websiteUrl` | — | `https` only |
| `visibility` | — | default `PUBLIC` |

Reserved usernames — `admin`, `api`, `support`, `about`, `login`, `settings`, `proofs`, `companies`, `builders`, `public`, `health` — are rejected with `422`, because `/builders/:username` shares a namespace with routes.

| Status | Code |
|---|---|
| `409` | `USERNAME_TAKEN` |
| `409` | `PROFILE_ALREADY_EXISTS` |

---

### `GET /builder-profile` → `200`

The owner's full profile.

```json
{
  "data": {
    "id": "b2c3d4e5-…",
    "username": "aisha-khan",
    "displayName": "Aisha Khan",
    "headline": "Growth marketer turning experiments into repeatable systems",
    "bio": "I build evidence-led growth programs…",
    "location": "Bengaluru, India",
    "availability": "Open to growth roles",
    "pronouns": "she/her",
    "websiteUrl": "https://aishakhan.example.com",
    "visibility": "PUBLIC",
    "showEmail": false,
    "showPhone": false,
    "phone": null,
    "avatarUrl": "https://s3.…?X-Amz-Signature=…",
    "hasResume": true,
    "skills": [ { "id": "7d6e5f4a-…", "slug": "campaign-strategy", "name": "Campaign Strategy",
                  "category": { "slug": "marketing", "name": "Marketing" } } ],
    "experiences": [
      { "id": "c3d4e5f6-…", "organisation": "Northstar Consumer Labs",
        "title": "Growth Marketing Associate",
        "description": "Runs acquisition experiments across paid and lifecycle channels.",
        "startDate": "2024-06-01", "endDate": null, "isCurrent": true, "sortOrder": 0 }
    ],
    "educations": [
      { "id": "d4e5f6a7-…", "institution": "St. Joseph's College of Commerce",
        "degree": "B.Com", "fieldOfStudy": "Marketing and Business Analytics",
        "description": "Graduated with distinction",
        "startDate": "2021-07-01", "endDate": "2024-05-31", "isCurrent": false, "sortOrder": 0 }
    ],
    "socialLinks": [
      { "id": "e5f6a7b8-…", "label": "LinkedIn", "url": "https://linkedin.com/in/aisha-khan", "sortOrder": 0 }
    ],
    "createdAt": "2026-07-01T08:00:00.000Z",
    "updatedAt": "2026-08-06T10:30:00.000Z"
  }
}
```

`hasResume` is a boolean, not a URL — the URL is issued on demand with a 5-minute TTL by `GET /builder-profile/resume`.

---

### `PATCH /builder-profile` → `200`

Any subset of the create fields, plus `showEmail`, `showPhone`, `phone`.

#### `username` immutability

Changeable **only while the builder has no verified proof**. Once a verified proof exists, public URLs reference the profile and the username freezes.

| Status | Code |
|---|---|
| `409` | `USERNAME_IMMUTABLE` — `details.reason = "has_verified_proofs"` |
| `409` | `USERNAME_TAKEN` |

#### Fields that are never accepted

`role` · `verificationStatus` · `proofCount` · `certificateCount` · any derived count.

Sending one is `422 VALIDATION_FAILED` naming the field, because every body schema is `.strict()`.

> This is the single most important authorization rule on the profile, inherited from the Firestore field allowlist — the one thing the old system got unambiguously right. It excluded `role`, `proofCount`, `certificateCount` and `username`, which is what stopped a user self-promoting to admin. Here it is stronger: the counts do not exist as columns at all, and the rejection is explicit rather than a silent drop.

---

### `GET /builder-profile/strength` → `200`

```json
{
  "data": {
    "score": 75,
    "criteria": [
      { "key": "avatar",          "label": "Add a profile photo",        "weight": 10, "met": true  },
      { "key": "headline",        "label": "Write a headline",           "weight": 10, "met": true  },
      { "key": "bio",             "label": "Write a bio of 120+ characters", "weight": 15, "met": true  },
      { "key": "skills",          "label": "Add at least 3 skills",      "weight": 15, "met": true  },
      { "key": "experience",      "label": "Add work experience",        "weight": 10, "met": true  },
      { "key": "education",       "label": "Add education",              "weight": 5,  "met": false },
      { "key": "socialLink",      "label": "Add a social or portfolio link", "weight": 5, "met": false },
      { "key": "resume",          "label": "Upload a resume",            "weight": 10, "met": true  },
      { "key": "verifiedProof",   "label": "Get one proof verified",     "weight": 20, "met": true  }
    ],
    "unmet": ["education", "socialLink"]
  }
}
```

Computed server-side so the client cannot drift from the rules. The endpoint returns the score **and** the unmet criteria, so the UI renders prompts without duplicating the logic.

> The v2 *Profile Strength* page: "completeness score for profile and portfolio, with prompts to fill gaps".

---

## 2. Skills, experience, education, links

### `PUT /builder-profile/skills` → `200`

Replace the whole set.

```json
{ "skillIds": ["7d6e5f4a-…", "8e7f6a5b-…", "9f8a7b6c-…"] }
```

0–30 items, all active, no duplicates.

`PUT` rather than add/remove endpoints: the UI is a multi-select, and a whole-set replacement removes an entire class of ordering and partial-failure bugs.

| Status | Code |
|---|---|
| `422` | `REFERENCED_ENTITY_NOT_FOUND` — `details.unknownIds` |

---

### `POST /builder-profile/experience` → `201`

```json
{
  "organisation": "Northstar Consumer Labs",
  "title": "Growth Marketing Associate",
  "description": "Runs acquisition experiments across paid and lifecycle channels.",
  "startDate": "2024-06-01",
  "endDate": null,
  "isCurrent": true
}
```

| Field | Required | Rules |
|---|:-:|---|
| `organisation` | ✅ | 1–200 |
| `title` | ✅ | 1–160 |
| `description` | — | ≤ 2,000 |
| `startDate` | ✅ | not in the future |
| `endDate` | — | `≥ startDate`. Must be `null` when `isCurrent` |
| `isCurrent` | — | default `false` |

`isCurrent: true` with an `endDate` is `422` — a contradiction, not something to silently resolve. Maximum 30 entries.

`PATCH /builder-profile/experience/:id` → `200` · `DELETE` → `204`. `sortOrder` is set via `PATCH`.

### Education

Identical shape at `/builder-profile/education`, with `institution` (required), `degree`, `fieldOfStudy`. Maximum 15 entries.

---

### `PUT /builder-profile/social-links` → `200`

```json
{
  "links": [
    { "label": "LinkedIn",  "url": "https://linkedin.com/in/aisha-khan" },
    { "label": "GitHub",    "url": "https://github.com/aisha" },
    { "label": "Portfolio", "url": "https://aishakhan.example.com" }
  ]
}
```

0–10 links. `label` 1–40 and unique within the set; `url` `https` only. Order in the array becomes `sortOrder`.

---

## 3. Avatar and resume

### `POST /builder-profile/avatar/upload-url` → `200`

`image/png`, `image/jpeg`, `image/webp`. Max 2 MB, min 128×128. Completing replaces and deletes the previous object.

Two-step presign/complete flow — see [`files.md`](files.md).

### `POST /builder-profile/resume/upload-url` → `200`

`application/pdf`, `application/msword`, `…wordprocessingml.document`. Max 10 MB. One per builder; the previous is deleted after the new one is `READY`.

### `GET /builder-profile/resume` → `200`

```json
{ "data": { "originalName": "aisha-khan-resume.pdf", "mimeType": "application/pdf",
            "sizeBytes": 284160, "url": "https://s3.…?X-Amz-Signature=…",
            "expiresAt": "2026-08-06T10:35:00.000Z", "uploadedAt": "2026-07-20T09:00:00.000Z" } }
```

**Owner and platform admin only.** 5-minute TTL.

> A resume is **never** readable by a company, including one the builder has applied to. The old `storage.rules` had this right (`allow read: if isOwner(userId)`) and it is preserved. If resume sharing with applied-to companies is wanted, it is a deliberate feature with its own consent flow — not a side effect of applying. Recorded in [`../known-gaps.md`](../known-gaps.md).

### `DELETE /builder-profile/resume` → `204`

---

## 4. Public

### `GET /public/builders/:username` → `200`

The portfolio. Optional auth — sending a token may reveal a `COMPANY_ONLY` profile.

```json
{
  "data": {
    "username": "aisha-khan",
    "displayName": "Aisha Khan",
    "headline": "Growth marketer turning experiments into repeatable systems",
    "bio": "I build evidence-led growth programs…",
    "location": "Bengaluru, India",
    "availability": "Open to growth roles",
    "pronouns": "she/her",
    "websiteUrl": "https://aishakhan.example.com",
    "avatarUrl": "https://s3.…?X-Amz-Signature=…",
    "email": null,
    "phone": null,
    "skills": [ { "slug": "campaign-strategy", "name": "Campaign Strategy",
                  "category": { "slug": "marketing", "name": "Marketing" },
                  "verifiedProofCount": 2 } ],
    "experiences": [ { "organisation": "Northstar Consumer Labs", "title": "Growth Marketing Associate",
                       "description": "…", "startDate": "2024-06-01", "endDate": null, "isCurrent": true } ],
    "educations":  [ { "institution": "St. Joseph's College of Commerce", "degree": "B.Com",
                       "fieldOfStudy": "Marketing and Business Analytics",
                       "startDate": "2021-07-01", "endDate": "2024-05-31", "isCurrent": false } ],
    "socialLinks": [ { "label": "LinkedIn", "url": "https://linkedin.com/in/aisha-khan" } ],
    "stats": { "verifiedProofs": 5, "featuredProofs": 3, "totalProofViews": 4210 },
    "featuredProofs": [
      { "slug": "d2c-launch-campaign-38-lower-cac", "title": "D2C Launch Campaign: 38% Lower CAC",
        "summary": "…", "skillCategory": { "slug": "marketing", "name": "Marketing" },
        "verifiedAt": "2026-08-05T14:22:00.000Z", "views": 1842 }
    ],
    "memberSince": "2026-07-01T08:00:00.000Z"
  }
}
```

**`verifiedProofCount` per skill is the point of the platform** — it is what makes a listed skill evidence rather than a claim. v2: "Skills — tagged skill list, backed by verified proofs."

`email` and `phone` are `null` unless `showEmail`/`showPhone` are on. `id` is never present.

#### Visibility

| `visibility` | Anonymous | Any authenticated | Company member | Owner / admin |
|---|:-:|:-:|:-:|:-:|
| `PUBLIC` | ✅ | ✅ | ✅ | ✅ |
| `COMPANY_ONLY` | `404` | `404` | ✅ | ✅ |
| `PRIVATE` | `404` | `404` | `404` | ✅ |

Always `404`, never `403` — a `403` confirms the username is taken and the profile exists.

A suspended or deleted user is `404` regardless of tier.

> Note that a verified proof stays publicly readable at its own URL even when the profile is `PRIVATE`. A proof is a portable credential; the tier governs the portfolio page and whether the author card links anywhere.

### `GET /public/builders/:username/proofs` → `200`

That builder's `VERIFIED` and `FEATURED` proofs, featured first, then newest verified. Same public projection as `GET /public/proofs/:slug`. Filters: `skillCategorySlug`, `skillSlug`. Cursor-paginated.

Subject to the same visibility rules as the profile.
