# Feature — Proof Discovery

**Requirements:** `PB-12`, `PB-13`, `PB-16`
**Tickets:** `206`, `207`
**API:** [`../../api/proofs.md`](../../api/proofs.md) §1, §7

---

## What it does

Two audiences, two endpoints. A builder needs to find and manage their own proofs across every status. The public needs to find verified work by skill and category. Both are list operations; neither should degrade as the platform grows.

v2: *All Proofs* — "full, filterable list of every proof ever created" — plus the status-scoped pages *Draft*, *Under Review*, *Verified*, *Featured*, *Archived Proofs*.

---

## Owner list — `GET /proofs`

One endpoint. Every v2 status-scoped nav page is this endpoint with a `status` filter — there is no separate resource per status.

| Parameter | Purpose |
|---|---|
| `status` (repeatable) | e.g. `?status=VERIFIED&status=FEATURED` |
| `skillCategoryId`, `skillId` | narrow by taxonomy |
| `q` | title search |
| `sort`, `order` | `createdAt` \| `updatedAt` \| `verifiedAt` \| `views` |
| `limit`, `cursor` | pagination |

### What was broken before

The old filter dropdown offered `All / Draft / Under Review / Changes Requested / Published` — four options against seven declared statuses, three of which (`Pending Verification`, `Verified`, `Rejected`) matched **nothing the system ever wrote**. A proof the instant after submission had no filter that would show it except "All". That is not a UI bug; it is a missing backend contract.

There was also **no `orderBy` anywhere in the codebase**, and the one query that existed (`where ownerId == uid`) was redundantly re-filtered client-side in JavaScript over the full result set.

### Pagination

Cursor-based, sorted on a composite key ending in `id` for a guaranteed total order. No total count is returned — `hasMore` is derived from fetching one extra row. See [`../../architecture/technical-design.md`](../../architecture/technical-design.md) §5.

Target: **p95 < 300ms at 10,000 proofs for one builder**, backed by the index `(ownerId, status, createdAt DESC, id DESC)`.

---

## Public directory — `GET /public/proofs` and `GET /public/proofs/:slug`

`VERIFIED` and `FEATURED` only, from `ACTIVE` owners. This is the platform's public face — the thing a company or a curious visitor actually sees, and the reason a proof is worth making in the first place.

| Filter | |
|---|---|
| `skillCategorySlug` | |
| `skillSlug` (repeatable) | |
| `q` | trigram-matched title search |
| `verifiedAfter` / `verifiedBefore` | date range |
| `sort` | `verifiedAt` \| `views` |

### The public gate is one predicate, written once

```sql
status IN ('VERIFIED', 'FEATURED') AND owner.status = 'ACTIVE'
```

Used identically by the list, the detail page, and the builder's public proof count. There is exactly one place this can be gotten wrong, and it is covered by a key-set test on the public mapper (see [`../../architecture/technical-design.md`](../../architecture/technical-design.md) §4).

### Slug lookup

`GET /public/proofs/:slug` — anything not `VERIFIED`/`FEATURED`, or belonging to a non-active owner, is `404`. Never `403`: a `403` would confirm the slug exists, leaking the existence of drafts and rejected work.

---

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a builder with proofs in every status | `GET /proofs?status=SUBMITTED` | only `SUBMITTED` proofs, none dropped |
| AC-2 | a builder with 10,000 proofs | list page 1 | responds < 300ms p95, cursor present |
| AC-3 | a full page of results | the cursor is followed | no duplicates, no gaps, even if a new proof was created between requests |
| AC-4 | any list request | an unknown query parameter is sent | `422`, not silently ignored |
| AC-5 | a proof at every one of the 8 statuses | filtered one status at a time | each appears in exactly the matching filter — no orphaned status |
| AC-6 | the public directory | requested with no filters | only `VERIFIED`/`FEATURED` proofs from active owners appear |
| AC-7 | a `DRAFT` proof's slug | requested at `/public/proofs/:slug` | `404` |
| AC-8 | a `VERIFIED` proof owned by a `SUSPENDED` user | requested publicly | `404` |
| AC-9 | the public directory | filtered by `skillSlug` | only proofs tagged with that skill, via the taxonomy join, not a string match |
| AC-10 | a public proof response | inspected | contains none of: `id`, `ownerId`, `status`, reviewer notes, storage keys |

---

## Out of scope

Full-text/linguistic search (a Universal Search service concern — this is trigram substring matching only) · saved searches · faceted aggregation counts on the directory · recommendation/ranking beyond explicit sort.
