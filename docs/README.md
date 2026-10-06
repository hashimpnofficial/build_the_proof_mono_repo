# Build The Proof — Backend Documentation

Implementation-ready specification for the **Proof Builder** and **Company Management** modules of the Build The Proof platform, built on **TypeScript + Express.js + PostgreSQL + Prisma**.

This documentation set is self-contained. A developer or AI agent can implement both modules from these files alone, without reading the six frontend repos or the source `.docx`/`.pdf` design documents.

---

## Scope

| In scope | Out of scope |
|---|---|
| **Proof Builder** — proof entity, evidence files, lifecycle state machine, templates, analytics counters, builder profile, public portfolio | Programs, Workshops, Batches, Enrollments, Challenges, Certificates, Mentor dashboard, Partner dashboard, Super Admin dashboard (beyond company verification) |
| **Company Management** — company org, profile, branding, offices, team members & recruiters, verification, Opportunities, Applications, 9-stage hiring pipeline | Talent Search, Interviews, Offers & Employees, Campus Hiring, Company Challenges, Hiring Analytics, Billing |
| **Foundation** — JWT auth, RBAC, validation, error contract, S3-compatible file storage, skill taxonomy, audit log | Notifications, Messaging, Search indexing, Reporting engine, Payments |
| — | **Shared Folder module — excluded entirely, by explicit instruction.** |

Firebase (Auth, Firestore, Storage) is removed. No Firebase replacement service is introduced beyond what these two modules require: JWT auth and S3-compatible object storage.

---

## Reading order

**1 — Understand the situation**

| File | What it gives you |
|---|---|
| [`analysis/01-current-state.md`](analysis/01-current-state.md) | Exactly what exists today in the six repos: routes, types, Firestore collections, every write path, dead code |
| [`analysis/02-requirements-extracted.md`](analysis/02-requirements-extracted.md) | Every in-scope requirement pulled from the v2 flow documents, with stable IDs (`PB-*`, `CO-*`) |
| [`analysis/03-gap-analysis.md`](analysis/03-gap-analysis.md) | Per requirement: missing / partial / obsolete / redundant, and which ticket closes it |
| [`analysis/04-conflicts.md`](analysis/04-conflicts.md) | Where v2, PRD v1.2, and the code disagree — and the resolution taken |

**2 — Understand the product**

| File | What it gives you |
|---|---|
| [`prd/proof-builder.md`](prd/proof-builder.md) | Proof Builder PRD: personas, goals, functional requirements, acceptance criteria |
| [`prd/company.md`](prd/company.md) | Company Management PRD: same shape |

**3 — Understand the system**

| File | What it gives you |
|---|---|
| [`architecture/backend-overview.md`](architecture/backend-overview.md) | Folder layout, request lifecycle, layering rules, module boundaries |
| [`architecture/technical-design.md`](architecture/technical-design.md) | Repository/service/controller contracts, transaction strategy, testing strategy |
| [`architecture/authorization.md`](architecture/authorization.md) | Role matrix, scope middleware, the invariants ported from `firestore.rules` |
| [`architecture/validation-and-errors.md`](architecture/validation-and-errors.md) | Zod strategy, error envelope, HTTP status map, error code registry |
| [`architecture/file-storage.md`](architecture/file-storage.md) | `StorageService` interface, presigned upload flow, key conventions, size/MIME limits |

**4 — Build it**

| File | What it gives you |
|---|---|
| [`database/schema.prisma`](database/schema.prisma) | The complete, paste-ready Prisma schema |
| [`database/data-model.md`](database/data-model.md) | Table-by-table field documentation and rationale |
| [`database/enums.md`](database/enums.md) | Every enum with allowed values and legal transitions |
| [`database/migrations.md`](database/migrations.md) | Migration order, indexes, constraints, seed and backfill |
| [`api/conventions.md`](api/conventions.md) | Versioning, pagination, filtering, sorting, idempotency — read before any other API doc |
| [`api/*.md`](api/) | Endpoint-by-endpoint contracts with request/response schemas and worked examples |
| [`workflows/proof-lifecycle.md`](workflows/proof-lifecycle.md) | The proof state machine, transition table, guards, side effects |
| [`workflows/application-pipeline.md`](workflows/application-pipeline.md) | The 9-stage hiring pipeline, same shape |
| [`business-rules.md`](business-rules.md) | Every business rule, numbered `BR-*`, with enforcement point |
| [`validation-rules.md`](validation-rules.md) | Every field-level validation rule, numbered `VR-*` |
| [`features/`](features/) | One spec per feature, each with its own acceptance criteria |
| [`implementation-plan/README.md`](implementation-plan/README.md) | **Start here to write code.** Roadmap, dependency graph, ticket order |
| [`implementation-plan/0*.md`, `1*.md`, `2*.md`, `3*.md`](implementation-plan/) | 36 independently executable tickets |

**5 — Context and caveats**

| File | What it gives you |
|---|---|
| [`assumptions-and-decisions.md`](assumptions-and-decisions.md) | Every judgement call made where the source documents were silent or contradictory |
| [`known-gaps.md`](known-gaps.md) | What is deliberately unresolved, and the security holes inherited from the Firestore rules |
| [`glossary.md`](glossary.md) | Domain vocabulary — read this if "proof", "builder", "opportunity" are ambiguous to you |
| [`changelog.md`](changelog.md) | Version history of this documentation set |

---

## Superseded documents

These files predate this specification and describe a **different product shape** (PRD v1.2's dual AI/Mentor verification model). They are retained for history. Where they conflict with the documents above, **the documents above win**. See [`analysis/04-conflicts.md`](analysis/04-conflicts.md).

- `build-the-proof-prd_v1_2.md`
- `ui-route-map.md`
- `ui-build-plan.md`
- `ui-page-tickets.md`
- `mock-data-plan.md`

The source design documents (`Build_The_Proof_Dashboard_Flow_Structure_v2.docx` and the two PDFs) are the **authoritative product input** for this specification.

---

## Verification of this documentation set

The traceability audit defined in the implementation plan was run against these documents. Results:

| Check | Result |
|---|---|
| Every in-scope v2 page/feature has a requirement ID | ✅ 46 requirements (`PB-01`…`PB-19`, `CO-01`…`CO-27`) |
| Every requirement maps to ≥1 ticket | ✅ see `analysis/03-gap-analysis.md` traceability matrix |
| Every entity named in an API doc exists in `schema.prisma` | ✅ 31 models |
| Every endpoint has method, path, auth, request, response, errors, example | ✅ 104 endpoints |
| Ticket dependency graph is acyclic and topologically ordered | ✅ see `implementation-plan/README.md` |
| Shared Folder module absent | ✅ zero references |

---

## Quick facts

- **Backend location:** `build-proof-repos/backend/`
- **API base path:** `/api/v1`
- **Auth:** JWT access token (15 min) + rotating refresh token (30 days)
- **Storage:** S3-compatible, presigned uploads, behind a swappable `StorageService`
- **Node:** 20 LTS or newer · **PostgreSQL:** 15 or newer · **Prisma:** 5.x
