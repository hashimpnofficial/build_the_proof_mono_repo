# API — Authentication

8 endpoints. Read [`conventions.md`](conventions.md) first.

Firebase Auth is removed. This replaces it: email + password, argon2id hashing, short-lived JWT access tokens, rotating opaque refresh tokens with reuse detection.

The old system had **no signup flow at all** — accounts existed only because a seed script called `auth.createUser()`, and five sets of demo credentials were hardcoded in the client bundle. None of that is carried forward.

---

## Token model

| Token | Form | TTL | Storage |
|---|---|---|---|
| Access | JWT, `HS256` | 15 min | client memory. Never `localStorage` |
| Refresh | opaque 32-byte random, base64url | 30 days | client `httpOnly` cookie or secure native storage; **SHA-256 hash** server-side |

### Access token claims

```json
{
  "sub": "9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b",
  "role": "BUILDER",
  "tv": 3,
  "iat": 1754472600,
  "exp": 1754473500
}
```

`tv` is the credential's `tokenVersion`. Changing a password increments it, which invalidates every outstanding access token at its next verification without a revocation list.

**Company memberships are deliberately not in the token.** Revoking someone's company access must take effect immediately, not at the next refresh. They are loaded per request in a single query.

### Rotation and reuse detection

Every `POST /auth/refresh` issues a new refresh token and marks the presented one `revokedAt` with `replacedBy` pointing at its successor. Presenting an already-rotated token means it was stolen — so the **entire token family for that user is revoked** and the response is `401 REFRESH_TOKEN_REUSED`. The legitimate user is logged out everywhere, which is the correct outcome when a token is known to be compromised.

---

## `POST /auth/register`

Create an account. Public. Rate limited: 3 per hour per IP.

### Request

```json
{
  "email": "aisha@example.com",
  "password": "correct-horse-battery-staple",
  "displayName": "Aisha Khan",
  "role": "BUILDER"
}
```

| Field | Type | Required | Rules |
|---|---|:-:|---|
| `email` | string | ✅ | valid email, ≤ 254, lowercased and trimmed |
| `password` | string | ✅ | 12–128 characters. No composition rules — length beats classes |
| `displayName` | string | ✅ | 2–120 characters |
| `role` | enum | — | `BUILDER` or `COMPANY_USER` only. Default `BUILDER` |

**`MENTOR`, `PARTNER` and `ADMIN` cannot be self-assigned.** Requesting one is `422`, not a silent downgrade — a silent downgrade would leave the caller believing they had a role they do not have.

Passwords are checked against a list of the 10,000 most common; a hit is `422 PASSWORD_TOO_WEAK`.

### Response `201`

```json
{
  "data": {
    "user": {
      "id": "9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b",
      "email": "aisha@example.com",
      "displayName": "Aisha Khan",
      "role": "BUILDER",
      "emailVerified": false,
      "createdAt": "2026-08-06T10:30:00.000Z"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIs…",
    "refreshToken": "kQ8vN2xR7pL4mT9wY6zA3bC5dE1fG0hJ",
    "expiresIn": 900
  }
}
```

### Errors

| Status | Code | When |
|---|---|---|
| `409` | `EMAIL_ALREADY_REGISTERED` | email in use |
| `422` | `PASSWORD_TOO_WEAK` | too short, or a known-common password |
| `422` | `VALIDATION_FAILED` | any field fails schema |
| `429` | `RATE_LIMITED` | > 3 per hour per IP |

---

## `POST /auth/login`

Public. Rate limited: 5 per 15 minutes per IP **and** email.

### Request

```json
{ "email": "aisha@example.com", "password": "correct-horse-battery-staple" }
```

### Response `200`

Same shape as register.

### Errors

| Status | Code | When |
|---|---|---|
| `401` | `INVALID_CREDENTIALS` | wrong password, **or the email does not exist** |
| `403` | `ACCOUNT_SUSPENDED` | `status = SUSPENDED` |
| `429` | `RATE_LIMITED` | limit exceeded |

An unknown email returns `INVALID_CREDENTIALS`, identical to a wrong password, in the same time — the hash comparison runs against a dummy hash when the user is absent. Distinguishing them turns login into an account-existence oracle and defeats the rate limit's purpose.

---

## `POST /auth/refresh`

Exchange a refresh token for a new pair. Public. Rate limited: 10 per minute per user.

### Request

```json
{ "refreshToken": "kQ8vN2xR7pL4mT9wY6zA3bC5dE1fG0hJ" }
```

### Response `200`

```json
{
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs…",
    "refreshToken": "nP3qW8sX1yZ5aB7cD9eF2gH4iJ6kL0mN",
    "expiresIn": 900
  }
}
```

The presented token is invalid from this moment. Clients must store the new one.

### Errors

| Status | Code | When |
|---|---|---|
| `401` | `REFRESH_TOKEN_INVALID` | unknown, expired, or the user is gone |
| `401` | `REFRESH_TOKEN_REUSED` | already rotated — **the whole family is revoked** |
| `403` | `ACCOUNT_SUSPENDED` | suspended since issue |

---

## `POST /auth/logout`

Revoke the current refresh token. Requires authentication.

### Request

```json
{ "refreshToken": "kQ8vN2xR7pL4mT9wY6zA3bC5dE1fG0hJ" }
```

### Response `204`

Idempotent — an already-revoked or unknown token still returns `204`. A logout endpoint that reports which tokens exist is an oracle.

---

## `POST /auth/logout-all`

Revoke every refresh token for the current user and increment `tokenVersion`, invalidating outstanding access tokens too. Requires authentication.

### Response `204`

This is the "I think my account is compromised" action. It is the only way to invalidate an access token before it expires.

---

## `GET /auth/me`

The authenticated user, with everything a client needs to render its shell in one call.

### Response `200`

```json
{
  "data": {
    "id": "9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b",
    "email": "aisha@example.com",
    "displayName": "Aisha Khan",
    "role": "BUILDER",
    "status": "ACTIVE",
    "emailVerified": false,
    "createdAt": "2026-08-06T10:30:00.000Z",
    "lastLoginAt": "2026-08-06T10:30:00.000Z",
    "builderProfile": {
      "id": "b2c3d4e5-…",
      "username": "aisha-khan",
      "visibility": "PUBLIC"
    },
    "companyMemberships": [
      {
        "companyId": "c3d4e5f6-…",
        "companySlug": "orbit-commerce",
        "companyDisplayName": "Orbit Commerce",
        "role": "RECRUITER",
        "companyVerificationStatus": "VERIFIED"
      }
    ]
  }
}
```

`builderProfile` is `null` until the user creates one. `companyMemberships` is `[]` for a user with none.

A client should call this once after login or refresh and cache it for the session. It is the replacement for the old `useAuthProfile()` hook, which opened a Firestore document subscription per component — and was mounted twice per page, so every page ran two auth listeners and two profile snapshots.

---

## `POST /auth/change-password`

Requires authentication.

### Request

```json
{ "currentPassword": "correct-horse-battery-staple", "newPassword": "a-different-long-passphrase" }
```

### Response `204`

Side effects, all in one transaction: the hash is replaced, `tokenVersion` is incremented, and **every refresh token for the user is revoked**. The caller must log in again — including on the device that made the request. A password change that leaves other sessions alive is not a password change.

### Errors

| Status | Code | When |
|---|---|---|
| `401` | `INVALID_CREDENTIALS` | `currentPassword` wrong |
| `422` | `PASSWORD_TOO_WEAK` | new password fails the policy |
| `422` | `VALIDATION_FAILED` | new equals current |

---

## `POST /auth/request-password-reset`

Public. Rate limited: 3 per hour per email.

### Request

```json
{ "email": "aisha@example.com" }
```

### Response `204`

**Always `204`**, whether or not the email exists, after a constant-delay response. Anything else is an account-existence oracle.

If the account exists, a single-use token valid for 1 hour is emailed. Only its hash is stored.

---

## `POST /auth/reset-password`

Public.

### Request

```json
{ "token": "rT8kL2mN5pQ9wX3yZ6aB1cD4eF7gH0jK", "newPassword": "a-different-long-passphrase" }
```

### Response `204`

Same side effects as change-password: hash replaced, `tokenVersion` incremented, all refresh tokens revoked, reset token consumed.

### Errors

| Status | Code | When |
|---|---|---|
| `410` | `INVITE_EXPIRED` | token expired or already used |
| `404` | `NOT_FOUND` | token never existed |
| `422` | `PASSWORD_TOO_WEAK` | fails the policy |

A consumed token is `410` and a nonexistent one is `404`, deliberately: the distinction is useful to a legitimate user and useless to an attacker, who cannot produce a valid-shaped token in the first place.

---

## Email verification

`emailVerified` exists on `User` and is exposed, but **no endpoint sets it in this phase**. Neither module gates anything on it. It is present so that adding verification later is a service change rather than a migration.

Recorded in [`../known-gaps.md`](../known-gaps.md).

---

## Security summary

| Concern | Measure |
|---|---|
| Password storage | argon2id, `m=19456 t=2 p=1`, tuned to ~250 ms |
| Password policy | 12–128 characters, common-password list. No composition rules |
| Refresh token storage | SHA-256 hash only. A database leak yields no usable token |
| Token theft | rotation + reuse detection, revoking the whole family |
| Brute force | 5 attempts per 15 min per IP+email |
| User enumeration | identical response, code and timing for unknown vs wrong-password |
| Immediate revocation | `logout-all` bumps `tokenVersion`; access tokens die at next verification |
| Privilege escalation | `role` is never accepted on any self-service endpoint |
| Transport | HTTPS only; HSTS via helmet |

### What is deliberately absent

| Absent | Reason |
|---|---|
| OAuth / social login | Neither module needs it. Adding a provider is additive |
| MFA | Recorded as a gap. Belongs with account settings, not with these two modules |
| Session cookies | Six separate origins. Bearer tokens avoid cross-site cookie complexity entirely, and remove CSRF as a concern |
| Demo credentials | The old system shipped five hardcoded logins **in the client bundle**. Seed fixtures now read `SEED_PASSWORD` from the environment and refuse to run when `NODE_ENV=production` |
