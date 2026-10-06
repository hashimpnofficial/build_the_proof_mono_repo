# Ticket 205 — Proof Templates

**Complexity:** S · **Order:** 13 · **Dependencies:** `200`

---

## Objective

Reusable authoring formats — the three named in the Detailed PDF — that prompt a builder toward a stronger proof. Feature spec: [`../features/proof-builder/03-proof-curation.md`](../features/proof-builder/03-proof-curation.md) "Templates".

## Scope

**In:** `proof_templates` table, `GET /proof-templates`, `templateId` on the proof record, seed data for the three launch templates.

**Out:** admin CRUD for templates (belongs to a future Content Management module); template versioning.

## Dependencies

`200` (the proof entity must exist to reference a template).

## Backend tasks

1. `modules/proof-template/` — minimal module: read-only to builders, no write endpoints in this phase.
2. `GET /proof-templates`: active templates, ordered, each with `prompts` (ordered `{field, prompt, hint}` array as `Json`) and `evidenceChecklist`.
3. `Proof.templateId` is `SetNull` on template deactivation — a proof created from a later-deactivated template must not be orphaned or break.
4. The template shapes the *client's* create form only; the resulting proof is an ordinary proof with no runtime dependency on its template beyond the recorded `templateId` (used for analytics in `208`).

## Database tasks

Migration `09_proof_templates` per [`../database/migrations.md`](../database/migrations.md) §2 — `proof_templates` table (`prompts` and `evidenceChecklist` as `Json`/`String[]`), plus `Proof.templateId` FK if not already added in `200`'s migration.

Seed data per [`../database/migrations.md`](../database/migrations.md) §5.2 — three templates: `project-write-up`, `case-study`, `code-sample`, each with real prompts (not placeholder text — see the feature spec for the actual prompt copy).

## API tasks

`GET /proof-templates` — [`../api/proofs.md`](../api/proofs.md) §6.

## Validation rules

None beyond `templateId` FK validity on proof create (already covered by VR-17).

## Acceptance criteria

AC-16 through AC-18 from [`../features/proof-builder/03-proof-curation.md`](../features/proof-builder/03-proof-curation.md):

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | `GET /proof-templates` | called | exactly 3 active templates, ordered, each with prompts and a checklist |
| AC-2 | a proof created with `templateId` set | inspected | `templateId` recorded; the proof is otherwise an ordinary proof |
| AC-3 | a template deactivated after proofs were created from it | those proofs are read | unaffected — `templateId` set to null via `SetNull`, proof data intact |

## Notes for the implementer

Write real prompt copy, not lorem ipsum — the whole value of a template is that the prompt itself ("A number is stronger than an adjective") teaches the builder what a strong proof looks like. Copy the exact seeded prompts from [`../features/proof-builder/03-proof-curation.md`](../features/proof-builder/03-proof-curation.md) rather than inventing new ones.
