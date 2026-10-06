# Feature — Team Management

**Requirements:** `CO-06`, `CO-07`, `CO-08`, `CO-09`, `CO-10`
**Tickets:** `103`, `104`
**API:** [`../../api/company.md`](../../api/company.md) §4–5

---

## What it does

Lets a company have more than one person acting on its behalf, with different permissions for different people. Covers listing members, inviting, accepting/revoking invitations, changing roles, removing members, and transferring ownership.

Entirely greenfield — see [`01-company-organisation.md`](01-company-organisation.md) for why the old single-row model couldn't support this at all.

---

## Roles

Ranked, so a "minimum role" check passes for anything above it:

| Rank | Role | Summary |
|---:|---|---|
| 4 | `OWNER` | everything, plus ownership transfer and deletion. Exactly one, always |
| 3 | `ADMIN` | everything except transferring or granting `OWNER` |
| 2 | `RECRUITER` | opportunities and the full pipeline; no settings, no team |
| 1 | `HIRING_MANAGER` | pipeline actions, but **only** on opportunities they're named on |
| 0 | `VIEWER` | read-only |

`HIRING_MANAGER` sits outside the strict rank order deliberately: below `RECRUITER` in general capability, but resource-scoped power on their own opportunities. Full matrix: [`../../architecture/authorization.md`](../../architecture/authorization.md) §5.

> v2's *Recruiters* page is just `GET /companies/:id/members?role=RECRUITER` — recruiters aren't a separate resource, they're a role filter on the member list.

---

## The one-owner invariant

**Exactly one active `OWNER` per company, always.** This is a **partial unique index**, not an application-level check:

```sql
CREATE UNIQUE INDEX company_members_single_owner_idx
  ON company_members (company_id) WHERE role = 'OWNER' AND status = 'ACTIVE';
```

Application code alone can't guarantee this under concurrency — two simultaneous "make me owner" requests could both pass a check-then-act test and both write. The index makes two owners *impossible*, not merely unlikely.

Transfer is a single transaction that promotes the target and demotes the current owner together:

```
BEGIN
  UPDATE company_members SET role='OWNER' WHERE id = target
  UPDATE company_members SET role='ADMIN' WHERE id = current_owner
COMMIT
```

The last owner can never be removed or demoted — attempting either is `409 LAST_OWNER_CANNOT_BE_REMOVED`.

---

## Invitations

Invite by email with a role (never `OWNER`). Token is single-use, valid 7 days, and **only its hash is stored** — the plaintext exists once, in the email.

| Rule | Enforcement |
|---|---|
| At most one pending invite per `(company, email)`, case-insensitive | partial unique index |
| Accepting requires the authenticated email to match the invited email | service check |
| Expired or already-accepted tokens can't be redeemed | `410 Gone`, not `404` — the token existed |

**Why `410`, not `404`:** distinguishing "this existed and is spent" from "this never existed" is useful to a legitimate confused user and useless to an attacker probing for valid tokens — since they can't produce a valid-shaped token in the first place, the distinction costs nothing on the attack surface.

Accepting an invitation promotes the accepting user's platform role from `BUILDER` to `COMPANY_USER` if needed, and creates the `CompanyMember` row — both in one transaction with token consumption.

---

## Removal is a soft delete

`CompanyMember.status → REMOVED`, row retained. `ApplicationStageEvent.actorId` and `AuditLog.actorId` continue to reference removed members — deleting the row would corrupt history that has nothing to do with whether they're still employed.

**Access revocation is immediate**, not "at next token refresh": company memberships are loaded fresh on every request (one query, cached for the request's lifetime), never embedded in the JWT. A removed member's very next API call sees the change.

---

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a company with one `OWNER` | that owner is removed | `409` |
| AC-2 | a company with one `OWNER` | that owner is demoted to `ADMIN` | `409` |
| AC-3 | an `OWNER` | they transfer ownership to an `ADMIN` | one transaction: target → `OWNER`, source → `ADMIN`; the partial index never observes two owners, even under concurrent transfer attempts |
| AC-4 | an `ADMIN` | they attempt `PATCH .../members/:id {"role":"OWNER"}` | `403 CANNOT_GRANT_OWNER` |
| AC-5 | a pending invitation, 8 days old | accepted | `410 INVITE_EXPIRED` |
| AC-6 | an already-accepted invitation | accepted again (replay) | `410 INVITE_ALREADY_ACCEPTED` |
| AC-7 | a user invited as `arjun@example.com` | a different authenticated user tries to accept the token | `403 INVITE_EMAIL_MISMATCH` |
| AC-8 | an existing active member | invited again | `409 MEMBER_ALREADY_EXISTS` |
| AC-9 | a pending invitation for `sana@example.com` | a second invitation is created for the same email | `409 INVITE_ALREADY_PENDING` |
| AC-10 | a member removed at 10:00 | they make an API call at 10:00:01 with their still-valid access token | `403` — membership checked fresh, not from the token |
| AC-11 | an invitation with `role: "OWNER"` | attempted | `403 CANNOT_GRANT_OWNER` |
| AC-12 | a `VIEWER` | they attempt to invite anyone | `403` |
| AC-13 | a `HIRING_MANAGER` | they list company members | `200` — read access is `VIEWER`-floor, available to everyone |

---

## Out of scope

Custom/company-defined roles beyond the five · SSO/SCIM provisioning · role-based approval workflows for invitations · bulk invite via CSV · member activity/last-seen tracking.
