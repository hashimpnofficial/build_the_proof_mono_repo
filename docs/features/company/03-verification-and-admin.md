# Feature — Verification and Platform Administration

**Requirements:** `CO-11`, `CO-12`, `CO-13`, `CO-14`
**Tickets:** `105`, `106`
**API:** [`../../api/company.md`](../../api/company.md) §6–7

---

## What it does

Establishes that a company is real before it can reach candidates, and gives platform operators the tools to police that trust — approve, reject, suspend, reinstate, and browse the directory.

Entirely greenfield. The old system's closest analogue is `approveProgram`/`rejectProgram` in the mentor app's data layer — a usable *shape* (status + reviewer + reason + cascading effect) but for a different entity, in a different module, never applied to companies.

---

## Why self-verification is impossible

**Approve, reject, suspend, and reinstate are platform `ADMIN` only. No company role reaches them — not even `OWNER`.**

This isn't an oversight to be relaxed later. A verification status a company can grant itself carries zero signal, and the entire value of "this company is verified" to a candidate depends on it being an assertion someone *else* made. See [`../../architecture/authorization.md`](../../architecture/authorization.md) §5.

---

## Verification lifecycle

```
UNVERIFIED ──submit──▶ PENDING ──approve──▶ VERIFIED
                          │
                          └──reject──▶ REJECTED ──resubmit──▶ PENDING
```

### Submission prerequisites — all reported at once

`legalName`, `website`, ≥ 1 office, ≥ 1 verification document. A company missing three of the four gets told about all three in one response, not one round trip at a time:

```json
{ "code": "COMPANY_VERIFICATION_INCOMPLETE", "details": { "unmet": ["website", "offices"] } }
```

### Rejection requires an actionable reason

`reason` is required, ≥ 20 characters, and **is shown to the company**. "Rejected" with no explanation just produces a resubmission of the same broken application.

---

## Suspension is a join predicate, not a bulk rewrite

This is the design decision that makes suspend/reinstate cheap and instant regardless of how many opportunities a company has published.

```sql
-- every public opportunity query joins on:
WHERE opportunities.status = 'PUBLISHED'
  AND companies.verification_status = 'VERIFIED'
  AND companies.is_suspended = false
```

Suspending sets one boolean on one row. Every published opportunity from that company disappears from public listings **in the same instant**, with zero writes to the opportunities table. Reinstating clears the boolean and everything reappears — again, zero per-opportunity writes.

`isSuspended` is deliberately **separate** from `verificationStatus`. A suspension is reversible without re-verifying: the company doesn't lose its verified status, it just goes dark publicly until reinstated. This also means a suspended company keeps its dashboard and can keep working its *existing* pipeline — suspension stops it reaching *new* candidates, it doesn't strand candidates already mid-process for a role. See [`../../business-rules.md`](../../business-rules.md) BR-66.

---

## Admin directory

`GET /admin/companies` — filterable by verification status, suspension, industry, with a trigram search over `displayName`/`legalName`. This one endpoint is both v2 Super Admin pages: *All Companies* (no filter) and *Pending / Verified* (`?verificationStatus=…`).

Each row carries derived counts (`members`, `opportunities`, `publishedOpportunities`, `applications`) and the current owner, so the admin doesn't need a follow-up request per company to triage the queue.

---

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a company missing `website` and offices | verification is submitted | `422` listing **both** unmet prerequisites |
| AC-2 | a company that already meets prerequisites | verification is submitted | `PENDING`, `documentObjectIds` attached |
| AC-3 | a `PENDING` company | an admin rejects it with a 10-character reason | `422 VERIFICATION_REASON_REQUIRED` |
| AC-4 | a `PENDING` company | an admin rejects it with a 40-character reason | `REJECTED`, reason stored and returned to the company |
| AC-5 | a `REJECTED` company | it resubmits | `PENDING` again |
| AC-6 | a `VERIFIED` company | its `OWNER` calls the approve endpoint | `403` — no company role reaches it |
| AC-7 | a `VERIFIED` company with 3 published opportunities | an admin suspends it | all 3 vanish from public listings in the same request cycle, with **zero writes** to the opportunities table |
| AC-8 | that suspended company | reinstated | all 3 reappear, again with zero opportunity writes |
| AC-9 | a suspended company | a recruiter moves an existing application to `INTERVIEW` | succeeds — the pipeline stays workable |
| AC-10 | a suspended company | a builder attempts to view its career page | `404` |
| AC-11 | the admin directory | filtered `?verificationStatus=PENDING` | only pending companies, each with member/opportunity/application counts |
| AC-12 | a company approval | it succeeds | an `AuditLog` entry is written in the same transaction |

---

## Out of scope

Automated/third-party verification (e.g. business registry API lookups) · tiered verification levels · verification expiry/re-verification cadence · public display of rejection history · appeals workflow beyond resubmission.
