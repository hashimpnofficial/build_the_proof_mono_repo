# Feature — Company Organisation

**Requirements:** `CO-01`, `CO-02`, `CO-03`, `CO-04`, `CO-05`
**Tickets:** `100`, `101`, `102`
**API:** [`../../api/company.md`](../../api/company.md) §1–3

---

## What it does

Gives a company an identity on the platform: its details, branding, career page, and physical offices. This is the foundation everything else in the module attaches to.

**Entirely greenfield.** The old system had no `Company` entity anywhere — a company was a single `profiles` row with `role: "company"`, whose only capability was searching public profiles. There is no prior implementation to port.

---

## Company as an organisation, not a login

`profileId === authUid === companyId` in the old model: one document, one login. v2 requires *Team Members* ("staff accounts with dashboard access") and *Recruiters* ("recruiter-specific accounts and permissions") — multiple humans, distinct permissions, one shared organisation.

That means splitting what used to be one row into three concepts: `User` (a person), `Company` (an organisation), and `CompanyMember` (the join, carrying the role). This is the single largest structural change in the module — see [`../../analysis/04-conflicts.md`](../../analysis/04-conflicts.md) C-08.

---

## Identity

| Field | Notes |
|---|---|
| `legalName` vs `displayName` | verification checks the legal name; the world sees the display name |
| `slug` | unique, derived from `displayName`, **frozen once the company has published its first opportunity** |
| `industry`, `sizeBand` | fixed enums, for filtering and display |
| `website`, `foundedYear` | optional |

Any user can create a company and becomes its `OWNER`. A user may belong to several companies with different roles in each — the platform role (`COMPANY_USER`) and the company membership role are two separate dimensions; see [`../../architecture/authorization.md`](../../architecture/authorization.md) §1.

---

## Branding and career page

A logo (2 MB max, min 128×128) and a brand colour, used on the public career page and on opportunity listings. Career page settings — headline, about text, and an `isCareerPageLive` toggle — are stored independently of eligibility.

**Storing intent separately from eligibility is deliberate.** A company can set `isCareerPageLive: true` at any verification status; it simply has no public effect until the company is also `VERIFIED` and not suspended. That means verification approval makes the page go live immediately, with no second action required from the company.

---

## Offices

Zero or more per company: label, address, city, region, country, and an `isPrimary` flag.

**At most one primary office**, enforced by a partial unique index — not application logic:

```sql
CREATE UNIQUE INDEX company_offices_single_primary_idx
  ON company_offices (company_id) WHERE is_primary = true;
```

Setting `isPrimary: true` on an office demotes the existing primary **in the same transaction**, so the endpoint stays usable rather than erroring on the second office.

Offices are referenced by opportunities for on-site and hybrid roles, and cannot be deleted while referenced — `409 OFFICE_IN_USE`.

---

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a registered user | they create a company | it exists at `verificationStatus = UNVERIFIED`; the creator is its sole `OWNER` |
| AC-2 | a company with no published opportunities | `slug` is changed | succeeds |
| AC-3 | a company with one published opportunity | `slug` is changed | `409 COMPANY_SLUG_IMMUTABLE` |
| AC-4 | a company with `isCareerPageLive: true` but `UNVERIFIED` | its public career page is requested | `404` |
| AC-5 | that same company | it becomes `VERIFIED` | the career page becomes reachable with no further write |
| AC-6 | a company with one office marked primary | a second office is created with `isPrimary: true` | the first is demoted, in one transaction; never two primaries |
| AC-7 | an office referenced by an opportunity | deletion is attempted | `409 OFFICE_IN_USE` with the referencing count |
| AC-8 | a user who already owns Company A | they create Company B | both exist; the user is `OWNER` of both independently |
| AC-9 | a company logo upload | a 3 MB PNG is submitted | `413 FILE_TOO_LARGE` |
| AC-10 | a company with an active application on one of its opportunities | deletion is attempted | `409 COMPANY_HAS_ACTIVE_APPLICATIONS` |

---

## Out of scope

Multiple offices as primary for different regions · company merger/split · legal entity hierarchies (parent/subsidiary) · custom career page themes beyond logo/colour · office-level opportunity quotas.
