# Enums

All 20 enums with their values, meaning, and legal transitions.

The old system had **one** real enum discipline (`ProofStatus`, of which two values were dead) plus `VerificationBadge = string`, which was untyped and carried a second, uncoordinated status. Everything below is a closed set, enforced by PostgreSQL.

---

## Identity

### `PlatformRole`

What kind of participant this person is. Set at registration, changeable only by a platform admin, and **never by the user themselves**.

| Value | Meaning | Was |
|---|---|---|
| `BUILDER` | Student / skill-proof creator. Default for self-registration | `"user"` |
| `MENTOR` | Reviewer / verifier | `"mentor"` |
| `PARTNER` | Institution staff. No capability in these two modules | `"partner"` |
| `COMPANY_USER` | Company staff. Powers come from `CompanyMember`, not from this | `"company"` |
| `ADMIN` | Platform operator | `"admin"` / `"super-admin"` |

`"user"` → `BUILDER` because v2 calls this persona a *Proof Builder* throughout, and `user` is a meaningless role name in a system where everyone is a user. The old `admin` / `super-admin` split — data vocabulary versus routing vocabulary, with no translation anywhere — is resolved to one value. See [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-07.

**Transitions:** any → any, by a platform admin only, never on their own account. Audited.

### `UserStatus`

| Value | Effect |
|---|---|
| `ACTIVE` | normal |
| `SUSPENDED` | login blocked; public proofs and profile hidden |
| `DELETED` | soft delete; email released for reuse; content anonymised |

```
ACTIVE ⇄ SUSPENDED        (admin)
ACTIVE, SUSPENDED → DELETED    (admin or self)   — terminal
```

### `ProfileVisibility`

| Value | Who may read the portfolio page |
|---|---|
| `PUBLIC` | anyone, including anonymous |
| `COMPANY_ONLY` | authenticated users holding a company membership |
| `PRIVATE` | owner and platform admin |

Replaces `allow read: if true` on `profiles`, under which **every profile was world-readable**.

Verified proofs stay publicly readable at their own URL regardless of tier — a proof is a portable credential. The tier governs the *portfolio page*.

**Transitions:** any → any, by the owner.

---

## Proof

### `ProofStatus`

The central enum. Assembled from the v2 nav page names across the Proof Builder and Mentor dashboards. See C-01 and C-02 for how this was derived and what was dropped.

| Value | Meaning | Public | Owner may edit |
|---|---|:-:|:-:|
| `DRAFT` | being written | ❌ | ✅ |
| `SUBMITTED` | awaiting a reviewer claim | ❌ | ❌ |
| `UNDER_REVIEW` | claimed by a reviewer | ❌ | ❌ |
| `VERIFIED` | approved; a public credential | ✅ | ❌ |
| `REVISION_REQUESTED` | returned for changes | ❌ | ✅ |
| `REJECTED` | did not meet the bar. Terminal | ❌ | ❌ |
| `FEATURED` | verified **and** pinned to the portfolio | ✅ | ❌ |
| `ARCHIVED` | hidden from public view, kept on record | ❌ | ❌ |

```
                    ┌────────────────────────────────┐
                    ▼                                │
  ┌───────┐ submit ┌───────────┐ claim ┌──────────────┐
  │ DRAFT │───────▶│ SUBMITTED │──────▶│ UNDER_REVIEW │
  └───────┘        └───────────┘◀──────└──────┬───────┘
      ▲                  ▲       release      │
      │                  │            ┌───────┼────────┐
   (delete)              │            ▼       ▼        ▼
                         │      ┌──────────┐ ┌───┐ ┌──────────┐
                         │      │ VERIFIED │ │REV│ │ REJECTED │
                         │      └────┬─────┘ │ISI│ └────┬─────┘
                         │      feature│     │ON │      │
                         │            ▼     └─┬─┘      │
                         │      ┌──────────┐   │        │
                         │      │ FEATURED │   │        │
                         │      └────┬─────┘   │        │
                         └───resubmit┘─────────┘        │
                                     │                  │
       VERIFIED / FEATURED / REJECTED└──── archive ─────┴──▶ ARCHIVED
                                                              │
                                        restore ──────────────┘
                                     (to the pre-archive state)
```

| Transition | From | To | Actor | Guard |
|---|---|---|---|---|
| `submit` | `DRAFT`, `REVISION_REQUESTED` | `SUBMITTED` | owner | submission gate |
| `claim` | `SUBMITTED` | `UNDER_REVIEW` | reviewer | not already claimed |
| `release` | `UNDER_REVIEW` | `SUBMITTED` | claiming reviewer / admin | — |
| `verify` | `UNDER_REVIEW` | `VERIFIED` | claiming reviewer / admin | — |
| `requestRevision` | `UNDER_REVIEW` | `REVISION_REQUESTED` | claiming reviewer / admin | reason ≥ 20 chars |
| `reject` | `UNDER_REVIEW` | `REJECTED` | claiming reviewer / admin | reason ≥ 20 chars |
| `feature` | `VERIFIED` | `FEATURED` | owner | ≤ 6 featured |
| `unfeature` | `FEATURED` | `VERIFIED` | owner | — |
| `archive` | `VERIFIED`, `FEATURED`, `REJECTED` | `ARCHIVED` | owner / admin | — |
| `restore` | `ARCHIVED` | *pre-archive state* | owner / admin | featured limit, if returning to `FEATURED` |
| `delete` | `DRAFT` | *(row removed)* | owner / admin | — |

Everything else is `409 PROOF_INVALID_TRANSITION`. Full table with side effects: [`../workflows/proof-lifecycle.md`](../workflows/proof-lifecycle.md).

#### Mapping from the old values

| Old | New | Note |
|---|---|---|
| `"Draft"` | `DRAFT` | |
| `"Pending Verification"` | `SUBMITTED` | |
| `"Under Review"` | `UNDER_REVIEW` | was a **dead value** — nothing ever wrote it |
| `"Changes Requested"` | `REVISION_REQUESTED` | |
| `"Verified"` | `VERIFIED` | was a **dead value** |
| `"Published"` | `VERIFIED` | `Verified` and `Published` were two states in v1.2; v2 collapses them |
| `"Rejected"` | `REJECTED` | |
| — | `FEATURED`, `ARCHIVED` | new in v2 |

**Dropped entirely:** `ai_reviewing`, `verification_type`, `source_flow`, confidence scores, the auto-publish threshold, the 3-attempt escalation counter, and the `AI Verified` / `Mentor Verified` badge split.

### `ProofFileKind`

| Value | Populated | Null |
|---|---|---|
| `FILE` | `objectId` | `url`, `label` |
| `LINK` | `url`, `label` | `objectId` |

Enforced by a `CHECK` constraint, not by application code.

**Immutable** — a file cannot become a link.

### `ReviewDecision`

| Value | Resulting proof status | Reason |
|---|---|---|
| `VERIFIED` | `VERIFIED` | optional |
| `REVISION_REQUESTED` | `REVISION_REQUESTED` | **required**, ≥ 20 chars |
| `REJECTED` | `REJECTED` | **required**, ≥ 20 chars |

A `ProofReview` row is never updated. A reviewer who changes their mind creates a new decision on a new review cycle.

---

## Company

### `CompanyRole`

Ranked. A check for a minimum role passes for anything above it.

| Rank | Value | Summary |
|---:|---|---|
| 4 | `OWNER` | Everything, plus ownership transfer and company deletion. Exactly one per company |
| 3 | `ADMIN` | Everything except transferring or granting `OWNER` |
| 2 | `RECRUITER` | Opportunities and the full pipeline. No settings, no team |
| 1 | `HIRING_MANAGER` | Pipeline actions, **only** on opportunities they are named on |
| 0 | `VIEWER` | Read-only |

`HIRING_MANAGER` is deliberately outside the linear order for pipeline actions: below `RECRUITER` in general, but resource-scoped power on its own opportunities. The policy function handles this explicitly rather than pretending the ranking covers it.

**Transitions:** any → any by `OWNER`. `ADMIN` may change roles but **may not grant or revoke `OWNER`**. The last `OWNER` cannot be demoted.

### `MemberStatus`

| Value | Effect |
|---|---|
| `ACTIVE` | membership grants its role |
| `REMOVED` | soft delete; the row is retained so `ApplicationStageEvent.actorId` history survives |

```
ACTIVE → REMOVED     (owner/admin)
REMOVED → ACTIVE     (re-invitation)
```

### `InviteStatus`

| Value | Meaning |
|---|---|
| `PENDING` | live, redeemable |
| `ACCEPTED` | consumed. Terminal |
| `REVOKED` | cancelled by an admin. Terminal |
| `EXPIRED` | past `expiresAt`. Terminal |

```
PENDING → ACCEPTED   (invitee, before expiry, email must match)
PENDING → REVOKED    (owner/admin)
PENDING → EXPIRED    (scheduled job, or lazily on access)
```

Accepting anything other than `PENDING` is `410 Gone` — the token existed, so `404` would be misleading.

### `VerificationStatus`

Used for company verification.

| Value | Can publish opportunities |
|---|:-:|
| `UNVERIFIED` | ❌ |
| `PENDING` | ❌ |
| `VERIFIED` | ✅ |
| `REJECTED` | ❌ |

```
UNVERIFIED ──submit──▶ PENDING ──approve──▶ VERIFIED
                          │
                          └──reject──▶ REJECTED ──resubmit──▶ PENDING
```

Suspension is **not** in this enum. `isSuspended` is a separate boolean, because a suspension is reversible without re-verifying — a suspended company returns to `VERIFIED`, not to `PENDING`.

**Approve, reject, suspend and reinstate are platform-admin-only.** No company role reaches them, including `OWNER`. A self-verifiable status would carry no signal.

### `CompanySizeBand`

`SIZE_1_10` · `SIZE_11_50` · `SIZE_51_200` · `SIZE_201_500` · `SIZE_501_1000` · `SIZE_1001_5000` · `SIZE_5000_PLUS`

Bands rather than an integer: companies do not report headcount accurately, and filtering wants buckets. Prefixed with `SIZE_` because a PostgreSQL enum label cannot begin with a digit.

### `Industry`

`TECHNOLOGY` · `FINANCE` · `HEALTHCARE` · `EDUCATION` · `RETAIL` · `MANUFACTURING` · `MEDIA` · `CONSULTING` · `NONPROFIT` · `GOVERNMENT` · `HOSPITALITY` · `TRANSPORT` · `ENERGY` · `REAL_ESTATE` · `OTHER`

A fixed enum rather than a lookup table: the list is stable, small, and used only for filtering and display. If it needs to become admin-editable it graduates to a table — recorded in [`../known-gaps.md`](../known-gaps.md).

---

## Opportunity

### `OpportunityStatus`

| Value | Public | Accepts applications | Pipeline workable |
|---|:-:|:-:|:-:|
| `DRAFT` | ❌ | ❌ | n/a |
| `PUBLISHED` | ✅ ¹ | ✅ ² | ✅ |
| `CLOSED` | ❌ | ❌ | ✅ |
| `ARCHIVED` | ❌ | ❌ | read-only |

¹ Also requires the company to be `VERIFIED` and not suspended.
² Also requires `applicationDeadline` to be in the future, or absent.

```
DRAFT ──publish──▶ PUBLISHED ──close──▶ CLOSED ──archive──▶ ARCHIVED
                                           ▲                    │
                                           └─────restore────────┘
```

`CLOSED → PUBLISHED` is **not** supported. Reopening would corrupt the meaning of `closedAt` and of every application's stage history; duplicating is the correct action.

### `OpportunityType`

The ten role types from the v2 *Create Opportunity* picker, verbatim.

`FULL_TIME` · `PART_TIME` · `INTERNSHIP` · `APPRENTICESHIP` · `FREELANCE` · `CONTRACT` · `CAMPUS` · `GRADUATE` · `REMOTE` · `WALK_IN`

**One filterable list, not ten pages.** v2 is explicit: "one filterable view across all role types, replacing nine separate type pages". There are no per-type endpoints.

`REMOTE` is a work mode masquerading as a role type in the source list — an internship can also be remote. It is retained for fidelity to the picker, and `workMode` carries the real semantics. See `AD-07`.

**Frozen once `PUBLISHED`.** Changing a live posting's type would invalidate every application already in its pipeline.

### `WorkMode`

`ON_SITE` · `HYBRID` · `REMOTE`

`ON_SITE` and `HYBRID` require an `officeId` belonging to the same company. `REMOTE` uses free-text `locationText` for a timezone or region constraint.

### `ExperienceLevel`

`INTERN` · `ENTRY` · `JUNIOR` · `MID` · `SENIOR` · `LEAD`

Ordered, so range filters ("mid and above") are possible.

### `CompensationPeriod`

`HOURLY` · `DAILY` · `MONTHLY` · `YEARLY` · `PROJECT`

Compensation is all-or-nothing: if either bound is set, both bounds, the currency and the period are required, and `min ≤ max` is enforced by a `CHECK`.

---

## Application

### `ApplicationStage`

The nine stages from v2 *Company Dashboard > Pipeline*, verbatim.

| Ordinal | Value | Meaning |
|---:|---|---|
| 0 | `APPLIED` | application received |
| 1 | `PROOF_REVIEW` | proof/portfolio being evaluated |
| 2 | `QUALIFIED` | passed screening |
| 3 | `SHORTLISTED` | advanced to a shortlist |
| 4 | `ASSESSMENT` | skills test or assignment issued |
| 5 | `INTERVIEW` | interview scheduled or completed |
| 6 | `OFFER` | offer extended |
| 7 | `HIRED` | offer accepted. Terminal |
| — | `REJECTED` | declined at any point. Terminal |

```
APPLIED → PROOF_REVIEW → QUALIFIED → SHORTLISTED → ASSESSMENT → INTERVIEW → OFFER → HIRED
   │            │            │            │            │            │          │
   └────────────┴────────────┴────────────┴────────────┴────────────┴──────────┴──▶ REJECTED
```

**Movement rules**

| Rule | Detail |
|---|---|
| Forward | may skip any number of stages. `APPLIED → SHORTLISTED` is one event recording both endpoints |
| Backward | **exactly one ordinal at a time**, requires a note, audited. It exists because mis-clicks happen; it is not a workflow |
| `REJECTED` | from any active stage. Requires a reason. Terminal |
| `HIRED` | only from `OFFER`. Terminal |
| Terminal | `HIRED` and `REJECTED` accept no further transition — `409 APPLICATION_TERMINAL` |
| Withdrawn | `withdrawnAt` set by the builder removes the application from the pipeline entirely; no transitions, excluded from stage counts |

The nine values also drive the v2 *Career > Applications* mirror on the builder side, where `HIRED` and `REJECTED` are presented together as "Outcome".

---

## Storage

### `StoragePurpose`

| Value | MIME allowlist | Max size |
|---|---|---:|
| `PROOF_EVIDENCE` | pdf, png, jpeg, webp, zip, docx, pptx, xlsx | 25 MB |
| `PROOF_COVER` | png, jpeg, webp | 5 MB |
| `AVATAR` | png, jpeg, webp | 2 MB |
| `RESUME` | pdf, doc, docx | 10 MB |
| `COMPANY_LOGO` | png, jpeg, webp | 2 MB |
| `VERIFICATION_DOC` | pdf, png, jpeg | 10 MB |

The purpose determines the allowlist, the size cap, the key prefix, and the visibility rule. It is set at presign time and immutable.

### `StorageStatus`

| Value | Meaning |
|---|---|
| `PENDING` | presigned, bytes not yet confirmed. **Invisible to every read path** |
| `READY` | size and magic bytes verified; usable |
| `FAILED` | verification failed; scheduled for deletion |

```
PENDING → READY    (complete: HEAD + magic-byte check both pass)
PENDING → FAILED   (verification failed)
PENDING → (swept)  (still PENDING after 60 minutes)
```

An object is not evidence until it is `READY`. This two-phase design is what makes the MIME allowlist meaningful — the old system had no MIME check anywhere, and a client-declared `Content-Type` is not evidence of anything.

---

## Summary

| Enum | Values | Has transitions |
|---|---:|:-:|
| `PlatformRole` | 5 | ✅ |
| `UserStatus` | 3 | ✅ |
| `ProfileVisibility` | 3 | ✅ |
| `ProofStatus` | 8 | ✅ |
| `ProofFileKind` | 2 | — |
| `ReviewDecision` | 3 | — |
| `CompanyRole` | 5 | ✅ |
| `MemberStatus` | 2 | ✅ |
| `InviteStatus` | 4 | ✅ |
| `VerificationStatus` | 4 | ✅ |
| `CompanySizeBand` | 7 | — |
| `Industry` | 15 | — |
| `OpportunityStatus` | 4 | ✅ |
| `OpportunityType` | 10 | — |
| `WorkMode` | 3 | — |
| `ExperienceLevel` | 6 | — |
| `CompensationPeriod` | 5 | — |
| `ApplicationStage` | 9 | ✅ |
| `StoragePurpose` | 6 | — |
| `StorageStatus` | 3 | ✅ |

**20 enums, 107 values.** Every transition-bearing enum is declared as a data table in code (`PROOF_TRANSITIONS`, `APPLICATION_TRANSITIONS`, …) and asserted against this document by test, so the two cannot drift.
