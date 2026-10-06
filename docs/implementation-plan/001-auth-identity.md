# Ticket 001 — Auth & Identity

**Complexity:** M · **Order:** 2 · **Dependencies:** `000`

---

## Objective

Replace Firebase Auth with self-hosted JWT authentication: registration, login, refresh rotation with reuse detection, logout, password change/reset. This is the foundation every subsequent ticket's `req.auth` depends on.

Full design: [`../api/auth.md`](../api/auth.md). The old system had **no signup flow at all** (accounts existed only via a seed script) and hardcoded demo credentials in the client bundle — neither is carried forward.

## Scope

**In:** `users`, `auth_credentials`, `refresh_tokens` tables; all 8 endpoints in `api/auth.md`; the `authenticate` middleware that populates `req.auth`.

**Out:** RBAC/authorization decisions (`002`), company memberships (`103`), builder profiles (`210`). Email verification is modeled (`emailVerified` column) but no endpoint sets it — see [`../known-gaps.md`](../known-gaps.md).

## Dependencies

`000` (server skeleton).

## Backend tasks

1. `modules/auth/` — full seven-file module structure per [`../architecture/technical-design.md`](../architecture/technical-design.md) §1.
2. Password hashing: argon2id, `m=19456 t=2 p=1` (tuned to ~250ms).
3. Access token: JWT `HS256`, 15 min TTL, claims `{ sub, role, tv, iat, exp }` per [`../api/auth.md`](../api/auth.md).
4. Refresh token: 32-byte random, base64url, **only the SHA-256 hash stored**. Rotation on every use; presenting an already-rotated token revokes the entire token family (`REFRESH_TOKEN_REUSED`).
5. `middleware/authenticate.ts` — verifies the Bearer token, populates `req.auth = { userId, role, memberships: [] }` (memberships populated in `002`); on missing/invalid token sets `req.auth = null` and does **not** reject (that's `requireAuth`'s job in `002`).
6. Common-password check against the top 10,000 list (bundle a static list; no external call).
7. Login timing: constant-time response whether or not the email exists (compare against a dummy hash when absent).
8. `change-password` and `reset-password`: bump `tokenVersion`, revoke every outstanding refresh token, in one transaction.
9. `logout-all`: same side effects, callable directly.

## Database tasks

Migration `01_init_foundation` per [`../database/migrations.md`](../database/migrations.md) §2:

- `users` (id, email unique+lowercased, emailVerified, role, status, displayName, timestamps, lastLoginAt)
- `auth_credentials` (1:1 with users, passwordHash, tokenVersion)
- `refresh_tokens` (tokenHash unique, revokedAt, replacedBy, expiresAt, userAgent, ipAddress)
- Raw SQL (§4.5 of migrations doc): `CREATE UNIQUE INDEX users_email_lower_idx ON users (lower(email));`

## API tasks

All 8 endpoints from [`../api/auth.md`](../api/auth.md): `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`, `GET /auth/me`, `POST /auth/change-password`, `POST /auth/request-password-reset`, `POST /auth/reset-password`.

## Validation rules

VR-01 through VR-06 from [`../validation-rules.md`](../validation-rules.md): email format/uniqueness, password 12–128 chars with common-password rejection, displayName 2–120, role restricted to `BUILDER`/`COMPANY_USER` at registration, new password ≠ current.

## Acceptance criteria

Ported directly from [`../api/auth.md`](../api/auth.md) error tables plus:

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | valid registration payload | submitted | `201`, user created, access+refresh tokens returned |
| AC-2 | `role: "ADMIN"` in a registration payload | submitted | `422` — not silently downgraded |
| AC-3 | correct email, wrong password | login | `401 INVALID_CREDENTIALS` |
| AC-4 | nonexistent email | login | `401 INVALID_CREDENTIALS` — identical response and timing to AC-3 |
| AC-5 | a suspended user | login | `403 ACCOUNT_SUSPENDED` |
| AC-6 | a valid refresh token | used once | new pair issued, old token marked `revokedAt`+`replacedBy` |
| AC-7 | an already-rotated refresh token | presented again | `401 REFRESH_TOKEN_REUSED`, **every** token for that user is revoked |
| AC-8 | an authenticated user | `POST /auth/change-password` with correct current password | succeeds; every refresh token for that user (including the one used to authenticate this request) is revoked |
| AC-9 | a nonexistent email | `POST /auth/request-password-reset` | `204`, identical to the existing-email case, constant delay |
| AC-10 | `GET /auth/me` | called twice in a row | both return in one query each — no duplicate auth listeners (fixing the old bug where `useAuthProfile()` ran twice per page) |

## Notes for the implementer

Demo/seed accounts must read `SEED_PASSWORD` from the environment and the seed script must refuse to run when `NODE_ENV=production` — see [`../database/migrations.md`](../database/migrations.md) §5.3. Do not hardcode any credential anywhere.
