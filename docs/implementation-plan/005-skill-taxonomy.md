# Ticket 005 — Skill Taxonomy

**Complexity:** S · **Order:** 6 · **Dependencies:** `000`

---

## Objective

Build the admin-managed skill taxonomy (`SkillCategory`, `Skill`) that proofs, builder profiles, and opportunities all reference by ID. Replaces the hard-coded `CategorySlug = "marketing" | "programming" | "finance"` TypeScript union and the free-text comma-split skills of the old system.

## Scope

**In:** `skill_categories`, `skills` tables; category and skill list/read endpoints; the `validateSkillIds()` function other modules call; seed data for the three launch categories.

**Out:** admin CRUD UI for managing the taxonomy (out of scope per the plan — Content Management module); skill-based search ranking (Universal Search, out of scope).

## Dependencies

`000` only — this module has no dependency on auth for its read endpoints (categories/skills are public reference data), though write/admin endpoints (deferred, see below) would need `001`+`002`.

## Backend tasks

1. `modules/skill/` — repository and service exposing `listCategories()`, `listSkills(categoryId?)`, and the cross-module function `validateSkillIds(ids: string[]): Promise<void>` (throws `422 REFERENCED_ENTITY_NOT_FOUND` with `details.unknownIds` if any ID doesn't resolve to an active skill).
2. Skills and categories are **never hard-deleted** — `isActive = false` only, so historical references on proofs/profiles/opportunities remain valid forever. Enforce this at the repository layer: no `delete()` method is exposed, only `deactivate()`.
3. Trigram search support for the skill picker UI: `GET /skills?q=` uses the `skills_name_trgm_idx` from the migrations doc.

## Database tasks

Migration `02_skill_taxonomy` per [`../database/migrations.md`](../database/migrations.md) §2:

- `skill_categories` (slug unique, name, description, colorToken, sortOrder, isActive)
- `skills` (slug unique, name, categoryId FK→Restrict, isActive; unique on `(categoryId, name)`)
- Raw SQL: `skills_name_trgm_idx` (§4.4).

Seed data per [`../database/migrations.md`](../database/migrations.md) §5.1 — the three launch categories (Marketing, Programming, Finance) with their seeded skills. **Nothing in the schema privileges these three** — an admin adds a fourth without a migration; they exist only as seed rows, not as an enum.

## API tasks

```
GET /skill-categories                → list all active categories
GET /skills?categoryId=&q=&limit=&cursor=   → list/search active skills
```

Both public, no auth required (reference data feeds pickers on public forms too).

## Validation rules

Category/skill `slug`: lowercase, hyphenated. `q` search parameter: ≥ 2 characters.

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | the seed data | `GET /skill-categories` | exactly 3 categories returned: marketing, programming, finance |
| AC-2 | `validateSkillIds(['valid-id', 'nonexistent-id'])` | called by another module | throws `422` with `details.unknownIds: ['nonexistent-id']` |
| AC-3 | a skill referenced by an existing proof | deactivated (`isActive = false`) | the proof's reference remains valid; the skill disappears from new-proof pickers |
| AC-4 | `GET /skills?q=next` | called | matches "Next.js" via trigram, tolerating the typo-adjacent query |
| AC-5 | a skill with duplicate `(categoryId, name)` | attempted via seed re-run | the seed is idempotent (upsert on natural key), no duplicate created |

## Notes for the implementer

This ticket is intentionally thin — it exists so `200` (proof), `210` (builder profile), and `110` (opportunity) all have something real to reference from day one rather than inventing placeholder skill IDs. Do not let those tickets embed their own copy of category logic; they call into this module.
