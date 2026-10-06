# Ticket 206 — Builder Listing, Filters, Pagination

**Complexity:** S · **Order:** 21 · **Dependencies:** `200`

---

## Objective

The owner's own proof list — every v2 status-scoped nav page collapsed into one endpoint with a status filter, correctly this time. Feature spec: [`../features/proof-builder/04-proof-discovery.md`](../features/proof-builder/04-proof-discovery.md) "Owner list".

## Scope

**In:** `GET /proofs` with the full filter/sort/pagination set.

**Out:** the public directory (`207`) — this ticket is owner-scoped only.

## Dependencies

`200` (proofs to list).

## Backend tasks

1. `GET /proofs`: **always** scoped to `req.auth.userId` — never returns another builder's proofs, regardless of query parameters.
2. Filters: `status` (repeatable — this single parameter *is* every v2 status-scoped page: Draft, Under Review, Verified, Featured, Archived), `skillCategoryId`, `skillId`, `q` (trigram title search), `sort`/`order`.
3. Cursor pagination per [`../architecture/technical-design.md`](../architecture/technical-design.md) §5 — composite sort key ending in `id`, `hasMore` derived from an extra fetched row, **no total count returned**.
4. This directly fixes the old filter dropdown, which offered `All/Draft/Under Review/Changes Requested/Published` against 7 declared statuses — 3 of which (`Pending Verification`, `Verified`, `Rejected`) matched nothing the system ever actually wrote, so a just-submitted proof was invisible in every filter except "All."

## Database tasks

No new tables. Confirm the compound index `(ownerId, status, createdAt DESC, id DESC)` from `200`'s migration is in place and verify with `EXPLAIN ANALYZE` at seeded volume (target: p95 <300ms at 10,000 proofs, per [`../architecture/technical-design.md`](../architecture/technical-design.md) §11).

## API tasks

`GET /proofs` — [`../api/proofs.md`](../api/proofs.md) §1.

## Validation rules

VR-124 through VR-131: `limit` 1–100 default 20, `cursor` decodable, `sort` allowlisted (never a raw column passthrough — this is what makes SQL injection through the sort parameter structurally impossible), unknown parameters rejected with `422`.

## Acceptance criteria

AC-1 through AC-5 from [`../features/proof-builder/04-proof-discovery.md`](../features/proof-builder/04-proof-discovery.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a builder with proofs in every one of the 8 statuses | `?status=SUBMITTED` | only `SUBMITTED` proofs, correctly — every status is a reachable, correctly-matching filter |
| AC-2 | a builder with 10,000 proofs | list page 1 | responds <300ms p95, cursor present |
| AC-3 | a full page of results, cursor followed, a new proof created in between | the next page is fetched | no duplicates, no gaps |
| AC-4 | an unknown query parameter | sent | `422`, not silently ignored |
| AC-5 | a builder | attempts to list another builder's proofs via any parameter manipulation | impossible — the scope is server-enforced from `req.auth`, never client-supplied |

## Notes for the implementer

The "correctly matching filter for every status" acceptance criterion (AC-1) is the whole point of this ticket compared to the old system — write a test that seeds one proof per status and confirms each is reachable via its own filter, not just that "All" returns everything.
