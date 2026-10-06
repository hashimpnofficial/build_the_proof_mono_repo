# Ticket 200 — Proof Entity CRUD

**Complexity:** M · **Order:** 9 · **Dependencies:** `001`, `002`, `003`, `005`

---

## Objective

Create, read, edit, delete a proof — before any evidence, lifecycle, or review logic. Unblocks the entire Proof Builder branch. Feature spec: [`../features/proof-builder/01-proof-authoring.md`](../features/proof-builder/01-proof-authoring.md).

## Scope

**In:** `proofs`, `proof_skills` tables; create/read/update/delete for `DRAFT`/`REVISION_REQUESTED`-editable proofs; the builder-chooses-category fix; taxonomy-referenced skills.

**Out:** evidence attachment (`201`); submit/review transitions (`202`/`203`); templates (`205`).

## Dependencies

`001`/`002` (owner must be authenticated and authorized), `003` (validation contract), `005` (skill/category validation).

## Backend tasks

1. `modules/proof/` — full seven-file structure.
2. `POST /proofs`: `skillCategoryId` is **required**, chosen explicitly by the builder — no defaulting logic of any kind. This directly fixes the old behaviour where the category silently defaulted to the first enrolled program's category, falling back to `"programming"`.
3. `skillIds`: 1–12, validated via `005`'s `validateSkillIds()` — never a free-text comma-split.
4. Slug generation via the retry-on-`P2002` pattern from [`../architecture/technical-design.md`](../architecture/technical-design.md) §6.
5. `PATCH /proofs/:id`: editable only in `DRAFT`/`REVISION_REQUESTED` (`409 PROOF_NOT_EDITABLE` naming `details.currentStatus` otherwise). `slug`/`status` never accepted from the client (schema `.strict()`).
6. `DELETE /proofs/:id`: `DRAFT` only (`409 PROOF_DELETE_NOT_ALLOWED` with `details.alternative: "archive"` otherwise). Cascades to evidence rows and storage prefix, deletion happening **after** transaction commit.

## Database tasks

Migration `06_proof_core` per [`../database/migrations.md`](../database/migrations.md) §2 — `proofs` table (per the full field list in [`../database/schema.prisma`](../database/schema.prisma), minus evidence/lifecycle fields that ship with later tickets if you split migrations further — otherwise include the full table now per the reference schema), `proof_skills` join, `ProofStatus` enum (all 8 values, even though only `DRAFT` is reachable until `202`/`203`/`204` land). Composite index `(ownerId, status, createdAt DESC, id DESC)`.

## API tasks

`POST /proofs`, `GET /proofs/:id`, `PATCH /proofs/:id`, `DELETE /proofs/:id` — [`../api/proofs.md`](../api/proofs.md) §1.

## Validation rules

VR-07 through VR-19 from [`../validation-rules.md`](../validation-rules.md): title 5–160, summary 10–280, description ≥50 (Markdown, no HTML), skillCategoryId required+active, skillIds 1–12 no duplicates, timeline ordering, tools ≤20 items.

## Acceptance criteria

AC-1 through AC-9, AC-19 from [`../features/proof-builder/01-proof-authoring.md`](../features/proof-builder/01-proof-authoring.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | an authenticated builder, valid payload | creates a proof | `DRAFT`, unique slug, `ProofStatusEvent(null → DRAFT)` |
| AC-2 | a create request with no `skillCategoryId` | submitted | `422` naming the field |
| AC-3 | a create request with 13 skills | submitted | `422` naming the limit |
| AC-4 | `<script>` in `description` | submitted | `422` — rejected, not sanitized |
| AC-5 | two proofs with the same title | created | both succeed, distinct slugs |
| AC-6 | a `DRAFT` proof | edited by the owner | succeeds |
| AC-7 | a `VERIFIED` proof (once `203` exists to reach it; stub-test now with a directly-seeded status) | edited | `409 PROOF_NOT_EDITABLE` |
| AC-8 | a `DRAFT` proof | edited by a non-owner | `404`, not `403` |
| AC-9 | a `DRAFT` proof | deleted by the owner | `204`, cascades |
| AC-10 | any create/update payload with `"status"` or `"slug"` | submitted | `422` — `.strict()` rejects it |

## Notes for the implementer

Even though only `DRAFT` proofs are reachable through this ticket's endpoints, model the full `ProofStatus` enum now (all 8 values) — `202`/`203`/`204` extend the same table's transitions rather than adding a new one. Seed a few directly-inserted non-draft fixtures (bypassing the API) to test the edit/delete guards against states this ticket alone can't produce.
