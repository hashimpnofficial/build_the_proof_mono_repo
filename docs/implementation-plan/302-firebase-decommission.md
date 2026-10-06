# Ticket 302 — Firebase Decommission

**Complexity:** M · **Order:** 35 · **Dependencies:** `300`

---

## Objective

Remove Firebase from the `proof-builder` and `company` frontend repos and replace `lib/firebase/*` with a typed client against the new backend. This is a **frontend-repo** ticket — it touches `proof-builder/` and `company/`, not `backend/`.

Explicitly out of scope: the `mentor`, `partner`, `admin`, and `public` repos. This plan covers only Proof Builder and Company Management; those four apps are untouched by this ticket and continue running against Firebase until their own (out-of-scope) modules are migrated.

## Scope

**In:** `proof-builder/` and `company/` repos only — removing `firebase`/`firebase-admin`/`firebase-tools` dependencies, deleting Firebase config files, replacing `lib/firebase/data.ts`'s exported functions with calls to the new REST API, replacing `useAuthProfile()`/`useAppData()` with the new auth flow and request/response data fetching.

**Out:** the `mentor`, `partner`, `admin`, `public` repos. Any new frontend feature work — this is a like-for-like backend swap, not a redesign of the UI.

## Dependencies

`300` — the full backend, both modules, hardened and tested, must exist before pointing a frontend at it.

## Backend tasks

*(These occur in the two frontend repos, not `backend/`.)*

1. **Delete** from both `proof-builder/` and `company/`: `firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json`, `storage.rules`, `scripts/seed-firebase.mjs`, `lib/firebase/client.ts`, `lib/firebase/demo-auth.ts`.
2. **Remove** `firebase`, `firebase-admin`, `firebase-tools` from `package.json` dependencies in both repos, and the four Firebase-related npm scripts (`seed:firebase`, `emulators`, `seed:emulator`, plus any Firebase-specific `setup`).
3. Build `lib/api/client.ts` in each repo: a typed fetch wrapper handling the `Authorization: Bearer` header, automatic refresh-on-401 (using the rotation flow from `001`), and the response envelope from [`../api/conventions.md`](../api/conventions.md).
4. Replace every exported function in the old `lib/firebase/data.ts` with an equivalent typed API call — map old call sites to new endpoints:
   - `useAuthProfile()` → new auth hook calling `GET /auth/me` once per session, cached (fixes the old bug where `PortalShell` and `PortalPage` each independently subscribed, running two auth listeners per page).
   - `useAppData(uid)` → per-resource fetches against the new list/detail endpoints (`GET /proofs`, `GET /companies`, etc.) — **the realtime `onSnapshot` behavior does not port**. Every list becomes refetch-on-navigate or an explicit manual refresh. This is a known, deliberate regression — see [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-11 and [`../known-gaps.md`](../known-gaps.md).
   - `createShowcaseProof()` / `createProofFromProgress()` → `POST /proofs` (program-linked creation is out of scope; only the showcase-equivalent path applies).
   - `submitProofForReview()` → `POST /proofs/:id/submit`.
   - `uploadProofFile()` → the two-step presign/complete flow from [`../api/files.md`](../api/files.md).
   - `updateUserProfile()` → `PATCH /builder-profile` or `PATCH /companies/:id` depending on the app.
   - `markNotificationsRead()` → **no equivalent** — notifications are out of scope for this migration; either strip the notifications UI or leave it pointed at nothing (flag to the user which is preferred; do not silently leave a broken feature).
5. Replace `LoginForm`'s `signInWithEmailAndPassword` call with `POST /auth/login` against the new endpoint; wire refresh-token storage per the client design.
6. Delete the demo-account hardcoded credentials block entirely — do not port it, even as a "dev convenience." Seed accounts for local development are documented in [`../database/migrations.md`](../database/migrations.md) §5.3 and read from environment variables.

## Database tasks

None in `backend/` — the target schema is already complete as of `300`.

## API tasks

No new backend endpoints — this ticket is entirely about the frontend consuming the ones that already exist.

## Validation rules

N/A.

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | either repo's `package.json` | inspected after this ticket | contains no `firebase`, `firebase-admin`, or `firebase-tools` dependency |
| AC-2 | either repo's file tree | inspected | contains no `firestore.rules`, `storage.rules`, `firebase.json`, `.firebaserc` |
| AC-3 | a user | logs in via the new `LoginForm` | receives and stores a working access/refresh token pair from the real backend |
| AC-4 | a proof | created via the new UI | appears via `GET /proofs` — no Firestore round-trip anywhere in the network trace |
| AC-5 | `PortalPage` and `PortalShell` both mount on one page load | inspected | `GET /auth/me` fires **once**, not twice — the old duplicate-listener bug is fixed, not carried forward |
| AC-6 | the `mentor`, `partner`, `admin`, `public` repos | inspected after this ticket | **unchanged** — still on Firebase, as intended, since they're out of scope |

## Notes for the implementer

Flag the loss of realtime updates explicitly to the user/product owner before this ticket is considered complete — it's a real behavior change (proof status changes no longer appear live without a manual refresh) and should be a conscious, communicated trade-off, not something discovered later. If server-sent events become a priority, the API is already shaped to support adding them without a redesign — see [`../analysis/04-conflicts.md`](../analysis/04-conflicts.md) C-11.
