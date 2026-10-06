# Changelog

Version history of this documentation set.

---

## v1.0 — 2026-08-06 — Initial specification

Complete implementation-ready documentation for the Proof Builder and Company Management modules of the Build The Proof platform, on a TypeScript + Express.js + PostgreSQL + Prisma backend, replacing Firebase.

### Source documents analyzed

- `Build_The_Proof_Dashboard_Flow_Structure_v2.docx` — treated as authoritative
- `Build_The_Proof_Dashboard_Flow_Structure_Detailed.pdf` — supporting detail
- `Build_The_Proof_Dashboard_Flow_Structure.pdf` — supporting detail
- `build-the-proof-prd_v1_2.md` and its dependent planning docs (`ui-route-map.md`, `ui-build-plan.md`, `ui-page-tickets.md`, `mock-data-plan.md`) — reviewed, found superseded by v2, marked as such
- The six existing frontend repos (`public`, `proof-builder`, `mentor`, `partner`, `company`, `admin`) — read in full for current-state analysis

### What was produced

| Area | Output |
|---|---|
| Analysis | Current-state inventory, 46 module requirements extracted (`PB-01`…`PB-19`, `CO-01`…`CO-27`) plus 6 cross-cutting (`X-01`…`X-06`), gap analysis with a full requirement→ticket traceability matrix, 13 documented conflicts between v2/PRD v1.2/the existing code |
| Product | PRDs for both modules, each with functional detail and numbered acceptance criteria |
| Architecture | Backend layering rules, technical design (module file contracts, transaction strategy, mapper pattern), authorization matrices, validation/error contract, file storage design |
| Database | Complete `schema.prisma` — 31 models, 20 enums, validated against Prisma 5.22 — plus field-by-field documentation, enum transition tables, and a full migration plan including raw-SQL partial indexes and a Firestore backfill script design |
| API | 104 endpoints across 7 contract documents, every one with request/response shapes and worked examples |
| Workflows | Full state-transition tables for the proof lifecycle (8 states, 12 transitions) and the application pipeline (9 stages) |
| Rules | 101 numbered business rules, 131 numbered validation rules, each with its enforcement point |
| Features | 10 feature specs (5 per module) with their own acceptance criteria |
| Implementation | 36 independently executable tickets with a dependency graph and suggested build order |
| Meta | 15 documented assumptions/decisions, 10 known gaps, a glossary, this changelog |

### Key decisions

- v2 flow structure adopted as authoritative over PRD v1.2; the dual AI/Mentor verification model is dropped in favor of v2's single human-reviewer lifecycle (`AD-01`, `AD-02`)
- Company Management scoped to organisation + hiring core (not the full 67-page v2 dashboard) (`AD-06`)
- Proof Builder scoped to proof core + workflow + portfolio (not the full 65-page v2 dashboard) (`AD-08`)
- The two modules connect through exactly one function (`getAttachableProof`), keeping them otherwise independently buildable (`AD-09`)
- Auth and file storage built from scratch as foundational tickets, since Firebase's removal leaves nothing to build on (`AD-11`)

Full list: [`assumptions-and-decisions.md`](assumptions-and-decisions.md).

### Defects in the existing system identified and fixed by design (not merely noted)

- **Path-collision bug**: evidence uploads used the literal string `"draft"` as the proof ID before the proof existed, causing same-named files across different proofs to silently overwrite each other. Fixed structurally — the proof must exist before evidence can be attached.
- **No MIME verification anywhere**: file type was never checked against actual content. Fixed with server-side magic-byte inspection on every upload.
- **Status-check-free submission**: `submitProofForReview()` could revert a `Verified` proof to `Pending Verification` with no guard. Fixed with a table-driven state machine rejecting any transition not explicitly legal.
- **Freely client-writable counters**: any signed-in user could set any proof's `likes` to any value under the old Firestore rules. Fixed by deriving all counts from append-only, uniquely-constrained rows (`ProofView`, `ProofSave`).
- **Overbroad mentor read access**: the old rules let any mentor read every proof, including other builders' unrelated drafts. Narrowed to `SUBMITTED` proofs plus a reviewer's own claims.
- **No company entity at all**: a "company" was a single user row with no team, no verification, and no hiring capability. Rebuilt as a first-class organisation with membership, roles, and a verification lifecycle.
- **Two divergent role vocabularies** (`"admin"` vs `"super-admin"`) with no translation between them. Collapsed into one enum.

Full detail: [`analysis/01-current-state.md`](analysis/01-current-state.md) and [`analysis/03-gap-analysis.md`](analysis/03-gap-analysis.md).

### Verification performed on this documentation set

- `npx prisma validate` and `npx prisma format` run clean against `database/schema.prisma`
- Every one of the 46 module requirements traced to at least one implementation ticket, and every ticket traced back to at least one requirement — zero orphans in either direction
- No reference to the Shared Folder module anywhere in the output, per the explicit exclusion instruction

Full audit results: [`README.md`](README.md) §"Verification of this documentation set".

---

## Format of future entries

```
## vX.Y — YYYY-MM-DD — Short title

### Changed
- ...

### Added
- ...

### Removed
- ...

### Why
- ...
```

Every future revision to this documentation set should be recorded here, even a single-ticket amendment — the point of a changelog for a spec, not just for code, is that "why did this requirement change" should never require re-reading the whole conversation history that produced the change.
