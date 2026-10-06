# Ticket 207 — Public Proof Directory & Slug Pages

**Complexity:** M · **Order:** 23 · **Dependencies:** `203`

---

## Objective

The public-facing surface — a searchable directory of verified work, and individual proof pages at stable URLs. This is what makes a proof worth making. Feature spec: [`../features/proof-builder/04-proof-discovery.md`](../features/proof-builder/04-proof-discovery.md) "Public directory".

## Scope

**In:** `GET /public/proofs`, `GET /public/proofs/:slug`, the public mapper and its key-set test, view recording, save/unsave.

**Out:** owner-scoped listing (`206`).

## Dependencies

`203` (proofs must be able to reach `VERIFIED`/`FEATURED` for there to be anything to list publicly).

## Backend tasks

1. **The public gate as one named, reused predicate**: `status IN ('VERIFIED','FEATURED') AND owner.status = 'ACTIVE'`. Write this once — as a query fragment or a repository method — and use it identically in the list, the slug lookup, and anywhere else (e.g. `211`'s portfolio) that needs to know if a proof is public. This is the single place it can be gotten wrong, and it must be covered by the public-mapper key-set test.
2. `GET /public/proofs`: filters `skillCategorySlug`, `skillSlug` (repeatable), `q` (trigram), `verifiedAfter`/`verifiedBefore`, `sort` (`verifiedAt`/`views`).
3. `GET /public/proofs/:slug`: anything not matching the public gate is `404` — **never `403`**, since a `403` would confirm the slug exists and leak the existence of drafts/rejected work.
4. Build `toPublicProofDto()` as a from-scratch object construction with an **explicit field list**, per [`../architecture/technical-design.md`](../architecture/technical-design.md) §4 — never a spread of the entity. Write the accompanying key-set snapshot test in the same commit.
5. `POST /public/proofs/:slug/view`: optional auth, rate-limited 60/min/IP, deduplicated on `(proofId, viewerHash, day)` where `viewerHash = SHA-256(userId ?? ip + rotating salt)` — no raw IP retained. Owner views excluded.
6. `POST /proofs/:id/save` / `DELETE .../save`: authenticated, idempotent via the `(proofId, userId)` composite primary key. Owners cannot save their own proof.

## Database tasks

Migration `10_proof_metrics` per [`../database/migrations.md`](../database/migrations.md) §2 — `proof_metrics`, `proof_views`, `proof_saves` tables. Raw SQL (§4.2): the partial index `proofs_public_idx` (`WHERE status IN ('VERIFIED','FEATURED')`). Trigram index `proofs_title_trgm_idx` (§4.4).

## API tasks

`GET /public/proofs`, `GET /public/proofs/:slug`, `POST /public/proofs/:slug/view`, `POST/DELETE /proofs/:id/save` — [`../api/proofs.md`](../api/proofs.md) §7.

## Validation rules

Standard public list-query validation; view/save endpoints have no body validation beyond auth/rate-limit.

## Acceptance criteria

AC-6 through AC-10 from [`../features/proof-builder/04-proof-discovery.md`](../features/proof-builder/04-proof-discovery.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | the public directory, no filters | requested | only `VERIFIED`/`FEATURED` proofs from `ACTIVE` owners |
| AC-2 | a `DRAFT` proof's slug | requested publicly | `404`, not `403` |
| AC-3 | a `VERIFIED` proof owned by a `SUSPENDED` user | requested publicly | `404` |
| AC-4 | filtered by `skillSlug` | requested | only proofs tagged with that skill via the taxonomy join, not a string match |
| AC-5 | a public proof response | inspected via the key-set test | contains none of `id`, `ownerId`, `status`, reviewer notes, storage keys |
| AC-6 | the same anonymous viewer | views a proof 50 times in one day | count increases by exactly 1 |
| AC-7 | a builder | saves their own proof | rejected |
| AC-8 | a builder | saves a proof twice | idempotent — one row, `204` both times |

## Notes for the implementer

This is the ticket that replaces `proof.likes`, which under the old rules **any signed-in user could set to any value, unlimited times**. Confirm the save endpoint's uniqueness is a genuine composite primary key, not an application-level check — a database constraint is what makes idempotency structural rather than best-effort.
