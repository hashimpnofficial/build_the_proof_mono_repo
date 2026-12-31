# Business Rules

> **Status (2026-11-03):** rules that mention reviewers, mentor verification or the states `SUBMITTED`, `UNDER_REVIEW`, `VERIFIED`, `REVISION_REQUESTED` or `REJECTED` describe the retired mentor-review design. The implemented model is owner publication; see [`workflows/proof-lifecycle.md`](workflows/proof-lifecycle.md). BR-84 has been corrected; the rest of the proof-lifecycle section has not been rewritten yet.

Every business rule, numbered, with its enforcement point and the requirement it serves.

**Enforcement point** matters as much as the rule. A rule enforced only in a service can be bypassed by a script; a rule enforced by a database constraint cannot. Where a rule is load-bearing for correctness under concurrency, it is pushed to the database deliberately.

| Marker | Meaning |
|---|---|
| 🗄️ | enforced by a database constraint or index — cannot be bypassed |
| ⚙️ | enforced in the service layer |
| 🔒 | enforced by authorization middleware or a policy function |
| ✔️ | enforced by schema validation |

---

## Identity and access

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-01** | A user can **never** change their own platform role. `role` is rejected on every self-service endpoint. | ⚙️ ✔️ | X-02 |
| **BR-02** | Only a platform `ADMIN` may change another user's role, and never their own. | 🔒 | X-02 |
| **BR-03** | `MENTOR`, `PARTNER` and `ADMIN` cannot be self-assigned at registration. Requesting one is `422`, not a silent downgrade. | ✔️ | X-01 |

> BR-01 is inherited from the Firestore profile field allowlist, which excluded `role`, `proofCount`, `certificateCount` and `username`. It is the one authorization decision in the old system that was unambiguously right, and it is the reason a user could not self-promote to admin.

---

## Proof — ownership and editing

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-04** | A proof owner can **never** reach `VERIFIED` or `FEATURED` by any route. No endpoint accepts a status as a writable field. | 🔒 ⚙️ | PB-08 |
| **BR-05** | A proof is editable only in `DRAFT` and `REVISION_REQUESTED`. | ⚙️ | PB-04 |
| **BR-06** | The owner may hard-delete a proof in any status. A company that was sent the proof keeps its snapshot and the files in it. | ⚙️ | PB-05 |
| **BR-07** | A proof's `slug` is frozen once it reaches `VERIFIED`. | ⚙️ | PB-16 |
| **BR-08** | A proof's `skillCategoryId` is chosen by the builder and is required. It is never defaulted. | ✔️ | PB-01 |

> BR-04 is a direct port of the Firestore rule for updates:
> `resource.data.status != 'Published' && request.resource.data.status != 'Published'`.
>
> BR-06 allowed deletes only in `DRAFT` until 2026-12-31. Archiving stays available for a builder who wants to hide a proof and keep it.
>
> BR-08 fixes a real defect: the old code never asked for a category. It silently defaulted to the first enrolled program's category, falling back to `"programming"`.

## Proof — lifecycle

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-09** | A proof cannot be submitted unless it has a title, summary, description ≥ 50 characters, a skill category, ≥ 1 skill, and ≥ 1 piece of `READY` evidence. **All** unmet conditions are reported at once. | ⚙️ | PB-06 |
| **BR-10** | Only one reviewer may hold a proof at a time. Claiming is a conditional update; the loser gets `409`. | 🗄️ ⚙️ | PB-07 |
| **BR-11** | Only the claiming reviewer, or a platform `ADMIN`, may decide a claimed proof. | 🔒 | PB-08 |
| **BR-12** | A revision request or a rejection requires a reason of ≥ 20 characters. | ✔️ | PB-08 |
| **BR-13** | `REJECTED` is terminal. There is no cooldown-then-redraft path. | ⚙️ | PB-08 |
| **BR-14** | Every status change writes a `ProofStatusEvent` in the **same transaction**. | ⚙️ | PB-06…11 |
| **BR-15** | Every reviewer decision writes a `ProofReview` row, never updated. | ⚙️ | PB-08 |
| **BR-16** | A `VERIFIED` proof must have a `verifiedAt`. | 🗄️ | PB-08 |

> BR-13 differs from PRD v1.2, which allowed `Rejected → (cooldown) → Draft`. A rejected proof that becomes a draft again makes the audit trail dishonest — the record would show a proof that was never rejected. The builder archives it and creates a new one.
>
> BR-16 is a `CHECK` constraint, making "verified with no verification date" representationally impossible. The old system produced exactly that state routinely, because `status` and `badge` were written in separate places.

## Proof — featured and archived

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-17** | Only a `VERIFIED` proof may be featured. | ⚙️ | PB-10 |
| **BR-18** | A builder may feature at most **6** proofs. | ⚙️ | PB-10 |
| **BR-19** | Archiving a `FEATURED` proof frees a featured slot. | ⚙️ | PB-11 |
| **BR-20** | Restoring returns the proof to its pre-archive state, read from the event log. If that was `FEATURED` and the limit is full, it restores to `VERIFIED` with `meta.downgradedFromFeatured`. | ⚙️ | PB-11 |
| **BR-21** | Archiving never deletes evidence. Archived means hidden, not destroyed. | ⚙️ | PB-11 |

## Proof — evidence

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-22** | A proof carries at most **20** evidence items, files and links combined. | ⚙️ | PB-02 |
| **BR-23** | Evidence files total at most **100 MB** per proof; each file at most **25 MB**. | ⚙️ | PB-02 |
| **BR-24** | A file's MIME type is verified against its **magic bytes**, never trusted from the client's `Content-Type`. | ⚙️ | PB-02 |
| **BR-25** | Evidence links must be `https`. `http`, `javascript:`, `data:` and `file:` are rejected. | ✔️ | PB-03 |
| **BR-26** | An evidence row is a `FILE` or a `LINK`, never both, never neither. | 🗄️ | PB-02 |
| **BR-27** | The proof must exist before evidence can be attached. Storage keys are server-generated and contain no client-supplied filename. | ⚙️ | PB-02 |
| **BR-28** | An upload is not evidence until it is `READY`. `PENDING` objects are invisible to every read path and are swept after 60 minutes. | ⚙️ | PB-02 |

> BR-24 is the check the old system had nowhere: `storage.rules` enforced size only, with **no MIME restriction at all**, and the file input carried no `accept` filter.
>
> BR-27 fixes the collision bug. The old client uploaded before creating the proof, passing the literal string `"draft"` as the proof ID, so every one of a user's uploads landed in `proofs/{uid}/draft/` and same-named files across two proofs silently overwrote each other.

## Proof — visibility and metrics

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-29** | A proof is public **only** when `status IN ('VERIFIED','FEATURED')` and its owner is `ACTIVE`. | ⚙️ | PB-16 |
| **BR-30** | A non-public proof returns `404` to anyone not entitled to know it exists — never `403`. | 🔒 | PB-16 |
| **BR-31** | A mentor may read `SUBMITTED` proofs and proofs they have claimed. **Nothing else.** | 🔒 | PB-07 |
| **BR-32** | No counter is ever client-writable. Views and saves are rows; counts are derived or incremented server-side. | 🗄️ ⚙️ | PB-15 |
| **BR-33** | A view is counted once per viewer per proof per day. Owner views are excluded. No raw IP is stored. | 🗄️ | PB-15 |
| **BR-34** | A save is one row per `(proofId, userId)` — idempotent by construction. Owners cannot save their own proof. | 🗄️ | PB-15 |

> BR-31 deliberately narrows the old rule. `firestore.rules` granted bare `isMentor()` on the proofs read, so **every mentor could read every proof**, including other builders' drafts.
>
> BR-32 replaces `proof.likes`, which under the old rules **any signed-in user could set to any value, unlimited times**.

---

## Builder profile

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-35** | `username` is globally unique, case-insensitive, and **immutable once the builder has a verified proof**. | 🗄️ ⚙️ | PB-17 |
| **BR-36** | Reserved usernames (`admin`, `api`, `support`, `login`, `proofs`, `companies`, `builders`, `public`, `health`, …) are rejected. | ✔️ | PB-17 |
| **BR-37** | Profile visibility governs the **portfolio page**. A verified proof stays publicly readable at its own URL regardless of tier. | ⚙️ | PB-19 |
| **BR-38** | `email` and `phone` are exposed publicly only when `showEmail` / `showPhone` are enabled. | ⚙️ | PB-19 |
| **BR-39** | A resume is readable by the owner and platform admins **only** — never by a company, including one applied to. | 🔒 | PB-18 |
| **BR-40** | Profile strength is computed server-side. The endpoint returns the score **and** the unmet criteria. | ⚙️ | PB-19 |
| **BR-41** | One resume per builder. Uploading replaces and deletes the previous object, after the new one is `READY`. | ⚙️ | PB-18 |
| **BR-42** | `isCurrent: true` on an experience or education entry with an `endDate` is a contradiction and is rejected. | ✔️ | PB-17 |

---

## Company — organisation

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-43** | The user who creates a company becomes its `OWNER`. | ⚙️ | CO-01 |
| **BR-44** | A user may belong to several companies, with a different role in each. | 🗄️ | CO-01 |
| **BR-45** | A company's `slug` is unique and **frozen once it has ever published an opportunity**. | 🗄️ ⚙️ | CO-03 |
| **BR-46** | A company cannot be deleted while any opportunity has a non-terminal application. | ⚙️ | CO-01 |
| **BR-47** | At most one office per company may be `isPrimary`. | 🗄️ | CO-05 |
| **BR-48** | An office referenced by an opportunity cannot be deleted. | 🗄️ | CO-05 |

## Company — team

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-49** | **Exactly one active `OWNER` per company, always.** | 🗄️ | CO-10 |
| **BR-50** | The last owner cannot be removed or demoted. | ⚙️ | CO-10 |
| **BR-51** | An `ADMIN` may change roles but **may not grant or revoke `OWNER`**. | 🔒 | CO-09 |
| **BR-52** | Ownership transfer promotes and demotes in **one transaction**. | ⚙️ 🗄️ | CO-10 |
| **BR-53** | Member removal is a soft delete. The row is retained so stage-event and audit history survives. | ⚙️ | CO-10 |
| **BR-54** | Removal takes effect on the removed member's **next request**, not at their next token refresh — memberships are loaded per request, not embedded in the JWT. | ⚙️ | CO-09 |
| **BR-55** | At most one `PENDING` invitation per `(company, email)`, case-insensitive. | 🗄️ | CO-07 |
| **BR-56** | An invitation expires after **7 days** and is single-use. Only its hash is stored. | 🗄️ ⚙️ | CO-07 |
| **BR-57** | The accepting user's email must match the invited email. A forwarded invitation cannot be redeemed by someone else. | ⚙️ | CO-08 |
| **BR-58** | An invitation may not grant `OWNER`. | ✔️ | CO-07 |
| **BR-59** | A `HIRING_MANAGER` may act only on opportunities where they are the named hiring manager. | 🔒 | CO-09 |

> BR-49 is a **partial unique index**, not an application check. Ownership transfer is a promote-and-demote pair; without the index, a race could leave a company with two owners or none.

## Company — verification

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-60** | Verification requires `legalName`, `website`, ≥ 1 office, and ≥ 1 document. **All** unmet prerequisites are reported at once. | ⚙️ | CO-11 |
| **BR-61** | Submission is allowed only from `UNVERIFIED` or `REJECTED`. | ⚙️ | CO-11 |
| **BR-62** | Approve, reject, suspend and reinstate are **platform `ADMIN` only**. No company role reaches them, including `OWNER`. | 🔒 | CO-12 |
| **BR-63** | A rejection requires a reason of ≥ 20 characters, shown to the company. | ✔️ | CO-12 |
| **BR-64** | A company may publish an opportunity only when `VERIFIED` and not suspended. | ⚙️ | CO-18 |
| **BR-65** | Suspension is applied as a **join predicate**, never a bulk rewrite. Suspending hides every published opportunity instantly; reinstating restores them with no per-record write. | ⚙️ | CO-13 |
| **BR-66** | A suspended company retains dashboard access and can work its existing pipeline. Suspension stops it reaching *new* candidates. | ⚙️ | CO-13 |
| **BR-67** | Verification documents are readable by company `OWNER`/`ADMIN` and platform admins only. | 🔒 | CO-11 |
| **BR-68** | A `VERIFIED` company must have a `verifiedAt`. | 🗄️ | CO-12 |

> BR-62 is not a convenience. A status a company can grant itself carries no signal, and the whole point of verification is that a candidate can trust it.
>
> BR-66 is deliberate: suspension must not strand candidates who are already mid-process for a role.

## Company — opportunities

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-69** | A draft may be created at any verification status; publishing is the gated action. | ⚙️ | CO-15 |
| **BR-70** | Publishing requires: `description` ≥ 100 chars, ≥ 1 skill, an `officeId` when `workMode` is not `REMOTE`, and a future `applicationDeadline` if set. **All** unmet conditions reported at once. | ⚙️ | CO-18 |
| **BR-71** | `type`, `title` and `slug` are frozen once `PUBLISHED`. Everything else stays editable, and every edit is audited. | ⚙️ | CO-18 |
| **BR-72** | Compensation is all-or-nothing: both bounds plus currency and period, with `min ≤ max`. | 🗄️ ✔️ | CO-17 |
| **BR-73** | `CLOSED → PUBLISHED` does not exist. Duplicating is the supported path. | ⚙️ | CO-19 |
| **BR-74** | Closing stops new applications; the existing pipeline stays fully workable. | ⚙️ | CO-19 |
| **BR-75** | Archiving requires `CLOSED`. An archived opportunity is read-only. | ⚙️ | CO-20 |
| **BR-76** | An opportunity may be hard-deleted only in `DRAFT`. | ⚙️ | CO-15 |
| **BR-77** | `officeId` and `hiringManagerId` must belong to the same company. | ⚙️ | CO-17 |
| **BR-78** | Opportunity `slug` is unique **within the company**, not globally. | 🗄️ | CO-15 |
| **BR-79** | There are no per-role-type resources or endpoints. Type is a filter on one list. | ⚙️ | CO-21 |

> BR-71: changing a live posting's `type` would invalidate every application already in its pipeline.
>
> BR-73: reopening would corrupt `closedAt` and leave every application's stage history showing a gap during which the opportunity was closed.

## Company — applications

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-80** | One application per `(opportunity, builder)`. | 🗄️ | CO-23 |
| **BR-81** | Only a `BUILDER` may apply. | 🔒 | CO-23 |
| **BR-82** | A member of the hiring company may not apply to that company's opportunity. | ⚙️ | CO-23 |
| **BR-83** | Applications are accepted only while the opportunity is `PUBLISHED` and its deadline has not passed. | ⚙️ | CO-23 |
| **BR-84** | At most **5** attached proofs, each owned by the applicant, not archived, and complete enough to publish (title 5+, summary 10+, description 50+ characters, a skill category, at least one skill, at least one ready evidence item or content block). A proof need not already be published, but an unfinished draft is refused with `PROOF_NOT_ATTACHABLE` and the list of what is missing. The same rule applies to challenge submissions. (Replaces the retired mentor-verification wording; BTP-QA-050.) | ⚙️ | CO-24 |
| **BR-85** | Attachments are frozen once the application leaves `PROOF_REVIEW`. | ⚙️ | CO-24 |
| **BR-86** | Every attachment stores a **snapshot** of the proof at attach time. The company always sees what was submitted. | ⚙️ | CO-24 |
| **BR-87** | Forward stage movement may skip any number of stages, recorded as one event with both endpoints. | ⚙️ | CO-25 |
| **BR-88** | Backward movement is **exactly one ordinal**, requires a note, and is audited. | ⚙️ | CO-25 |
| **BR-89** | `HIRED` is reachable only from `OFFER`. | ⚙️ | CO-25 |
| **BR-90** | `HIRED` and `REJECTED` are terminal. | ⚙️ | CO-25 |
| **BR-91** | A rejection requires an internal reason of ≥ 20 characters. | ✔️ | CO-25 |
| **BR-92** | A withdrawn application accepts no transitions and is excluded from stage counts. | ⚙️ | CO-27 |
| **BR-93** | Every stage change writes an `ApplicationStageEvent` in the **same transaction**. | ⚙️ | CO-25 |
| **BR-94** | An applicant **never** sees `internalNote`, `rejectionReason`, a stage-event `note`, another applicant, stage counts, or the hiring manager's identity. Enforced by three separate columns, not one column with a flag. | ⚙️ | CO-27 |
| **BR-95** | A company **never** sees an applicant's email, phone or resume, regardless of the applicant's profile settings. | ⚙️ | CO-26 |
| **BR-96** | Bulk stage changes evaluate each item independently and return per-item results. A failure does not roll back the successes. | ⚙️ | CO-26 |

> BR-94: an honest internal rejection reason is what makes a hiring process auditable and improvable. Sending it verbatim to a candidate is a different act requiring different words — hence `candidateMessage` as a separate field.

---

## Cross-cutting

| # | Rule | Where | Req |
|---|---|---|---|
| **BR-97** | Every privileged and state-changing action writes an `AuditLog` row **in the same transaction** as the change. | ⚙️ | X-06 |
| **BR-98** | Skills are never hard-deleted. `isActive = false` removes them from pickers while preserving every historical reference. | 🗄️ | X-05 |
| **BR-99** | Uniqueness is enforced by database constraints, never by read-then-write. Slug generation retries on `P2002`. | 🗄️ | — |
| **BR-100** | Storage deletion happens **after** the database transaction commits, never inside it. | ⚙️ | X-04 |
| **BR-101** | Public responses are built by a mapper that constructs a new object from an explicit field list. It never spreads an entity and never deletes keys. | ⚙️ | — |

> BR-101 is why a field added to a Prisma model cannot leak by default: the public mapper has to be edited, in a reviewable diff, and a key-set test fails until someone decides.

---

## Rules deliberately **not** carried forward

Five Firestore rules were security holes rather than business rules. They existed only because Firestore cannot run server-side logic.

| Old rule | Hole | Replacement |
|---|---|---|
| `proofs`: any signed-in user may update `['likes']` | anyone could set any proof's like count to any value | BR-32, BR-34 |
| `programs`: any signed-in user may update `['enrollments','updatedAt']` | anyone could inflate any program's enrollment count | out of scope; the pattern is banned |
| `batches`: any signed-in user may update `['enrolledCount','status']` | anyone could fill or close any batch | out of scope; same |
| `notifications`: `allow create: if isSignedIn()` | anyone could send a notification to anyone | out of scope; notifications will be server-emitted only |
| `proofs` read: bare `isMentor()` | every mentor could read every proof | BR-31 |

**101 rules. Every one traces to a requirement, a source document, or a defect being fixed.**
