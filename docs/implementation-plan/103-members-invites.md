# Ticket 103 — Members & Invites

**Complexity:** M · **Order:** 14 · **Dependencies:** `100`

---

## Objective

Turn a company from a single-owner shell into a real team: list members, invite by email, accept/revoke invitations, change roles, remove members, transfer ownership. Feature spec: [`../features/company/02-team-management.md`](../features/company/02-team-management.md).

**Entirely greenfield.** The old system had no concept of company staff at all.

## Scope

**In:** `company_invites` table, the single-owner partial index and its transfer transaction, invite lifecycle, member CRUD, the soft-delete-on-remove pattern.

**Out:** custom/company-defined roles beyond the fixed five (`104` refines what `RECRUITER` specifically can do, but the role enum itself is fixed here).

## Dependencies

`100` (company and its initial `OWNER` membership must exist).

## Backend tasks

1. `POST /companies/:id/invites`: generate a single-use token, store **only its SHA-256 hash**, 7-day expiry, `role` may not be `OWNER` (`403 CANNOT_GRANT_OWNER`).
2. `GET /invites/:token`: public preview — company display name/slug/logo, role, invited email, `requiresRegistration` flag. **No company ID, no member list** in this response — a forwarded token is a bearer credential.
3. `POST /invites/accept`: authenticated-email-must-match-invited-email check (`403 INVITE_EMAIL_MISMATCH`); one transaction consumes the token, creates the `CompanyMember` row, promotes platform role `BUILDER`→`COMPANY_USER` if applicable.
4. `PATCH /companies/:id/members/:memberId`: role changes. `ADMIN` may not grant/revoke `OWNER` (`403 CANNOT_GRANT_OWNER`); demoting the sole owner is `409 LAST_OWNER_CANNOT_BE_REMOVED`.
5. `DELETE /companies/:id/members/:memberId`: soft delete only — `status = REMOVED`, row retained so future `ApplicationStageEvent.actorId`/`AuditLog.actorId` references (from `120`+) stay valid.
6. `POST /companies/:id/transfer-ownership`: **one transaction** — target promoted to `OWNER`, caller demoted to `ADMIN`. Never two separate writes a client could observe mid-transition.

## Database tasks

Migration `13_company_team` per [`../database/migrations.md`](../database/migrations.md) §2:

- `company_invites` (email, role, tokenHash unique, status, invitedById, expiresAt, acceptedAt, revokedAt)
- Raw SQL (§4.1): `company_members_single_owner_idx` (partial unique on `role='OWNER' AND status='ACTIVE'`) and `company_invites_pending_idx` (partial unique on `(companyId, lower(email)) WHERE status='PENDING'`).

If `company_members` doesn't already exist from `002`/`100`, create it here.

## API tasks

`GET/PATCH/DELETE /companies/:id/members[/:memberId]`, `POST /companies/:id/transfer-ownership`, `GET/POST/DELETE /companies/:id/invites[/:inviteId]`, `GET /invites/:token`, `POST /invites/accept` — [`../api/company.md`](../api/company.md) §4–5.

## Validation rules

VR-75 through VR-83: invite email valid, role not `OWNER`, no duplicate active membership, no duplicate pending invite (case-insensitive), accept requires email match and non-expired/non-consumed token, role-change guards.

## Acceptance criteria

The full AC list from [`../features/company/02-team-management.md`](../features/company/02-team-management.md) — 13 criteria, notably:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a company with one `OWNER` | that owner is removed or demoted | `409` in both cases |
| AC-2 | an `OWNER` transfers to an `ADMIN` | under concurrent transfer attempts | the partial index never observes two owners |
| AC-3 | an invitation, 8 days old | accepted | `410 INVITE_EXPIRED` |
| AC-4 | invited as `arjun@example.com` | a different user's session accepts the token | `403 INVITE_EMAIL_MISMATCH` |
| AC-5 | a member removed at 10:00 | they call the API with their still-valid access token at 10:00:01 | `403` — see `002`'s per-request membership loading |

## Notes for the implementer

Write the concurrency test for AC-2 explicitly — spin up two transfer requests in parallel against the same company and assert the database never contains two `ACTIVE OWNER` rows, not just that the API returned sensible-looking responses. The partial unique index is the actual safety net; the test should try to defeat it, not just exercise the happy path.
