# Technical Design

Concrete contracts for every layer. Read [`backend-overview.md`](backend-overview.md) first.

---

## 1. Module file contracts

Every module folder has the same seven files. Below is `company` as the reference; every other module mirrors it exactly.

### 1.1 `*.routes.ts`

Path, method, middleware chain, controller. Nothing else — no inline handlers, no logic.

```ts
import { Router } from 'express';
import { requireAuth, requireCompanyRole, requirePlatformRole } from '@/middleware/authorize';
import { validate } from '@/middleware/validate';
import * as ctrl from './company.controller';
import * as s from './company.schema';

export const companyRoutes = Router();

companyRoutes.post('/',
  requireAuth,
  validate({ body: s.createCompanyBody }),
  ctrl.createCompany);

companyRoutes.get('/:companyId',
  requireAuth,
  requireCompanyRole('VIEWER'),          // VIEWER = the floor; any higher role passes
  validate({ params: s.companyIdParam }),
  ctrl.getCompany);

companyRoutes.patch('/:companyId',
  requireAuth,
  requireCompanyRole('ADMIN'),
  validate({ params: s.companyIdParam, body: s.updateCompanyBody }),
  ctrl.updateCompany);

companyRoutes.post('/:companyId/verification/approve',
  requireAuth,
  requirePlatformRole('ADMIN'),
  validate({ params: s.companyIdParam }),
  ctrl.approveVerification);
```

Middleware order is fixed and never varies: `requireAuth` → authorization → `validate` → controller.

### 1.2 `*.controller.ts`

Reads validated input, calls exactly one service method, maps, responds. No `try`/`catch`.

```ts
import type { Request, Response } from 'express';
import * as service from './company.service';
import { toCompanyDto } from './company.mapper';

export async function createCompany(req: Request, res: Response) {
  const company = await service.createCompany(req.auth!.userId, req.body);
  res.status(201).json({ data: toCompanyDto(company) });
}

export async function listCompanies(req: Request, res: Response) {
  const { items, nextCursor } = await service.listCompanies(req.auth!, req.query);
  res.json({
    data: items.map(toCompanyDto),
    meta: { nextCursor, hasMore: nextCursor !== null },
  });
}
```

If a controller grows a conditional, the condition belongs in the service.

### 1.3 `*.service.ts`

All business logic. Owns transactions. Throws `AppError`. Never imports `express`.

```ts
import { prisma } from '@/lib/prisma';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import * as repo from './company.repository';
import * as policy from './company.policy';
import { auditService } from '@/modules/audit/audit.service';

export async function submitForVerification(actor: Actor, companyId: string, documentIds: string[]) {
  const company = await repo.findByIdWithOffices(companyId);
  if (!company) throw new NotFoundError('COMPANY_NOT_FOUND');

  policy.assertCanManageCompany(actor, company);           // throws ForbiddenError

  if (company.verificationStatus !== 'UNVERIFIED' && company.verificationStatus !== 'REJECTED') {
    throw new ConflictError('COMPANY_VERIFICATION_NOT_SUBMITTABLE', {
      currentStatus: company.verificationStatus,
    });
  }

  const unmet: string[] = [];
  if (!company.legalName)          unmet.push('legalName');
  if (!company.website)            unmet.push('website');
  if (company.offices.length === 0) unmet.push('offices');
  if (documentIds.length === 0)    unmet.push('documents');
  if (unmet.length) throw new ValidationError('COMPANY_VERIFICATION_INCOMPLETE', { unmet });

  return prisma.$transaction(async (tx) => {
    const updated = await repo.setVerificationStatus(companyId, 'PENDING', tx);
    await repo.attachVerificationDocuments(companyId, documentIds, tx);
    await auditService.record({
      actorId: actor.userId, action: 'company.verification.submitted',
      entityType: 'Company', entityId: companyId,
      before: { verificationStatus: company.verificationStatus },
      after:  { verificationStatus: 'PENDING' },
    }, tx);
    return updated;
  });
}
```

Note the shape: **load → authorize → check state → validate preconditions collecting *all* failures → transact → audit → return.** Every service method that changes state follows it.

### 1.4 `*.repository.ts`

Prisma only. Returns entities or `null`. Never throws domain errors, never checks permissions.

```ts
import { prisma } from '@/lib/prisma';
import type { Prisma, PrismaClient } from '@prisma/client';

type Tx = Prisma.TransactionClient | PrismaClient;

export function findById(id: string, tx: Tx = prisma) {
  return tx.company.findUnique({ where: { id } });
}

export function findByIdWithOffices(id: string, tx: Tx = prisma) {
  return tx.company.findUnique({ where: { id }, include: { offices: true } });
}

export function setVerificationStatus(id: string, status: VerificationStatus, tx: Tx = prisma) {
  return tx.company.update({ where: { id }, data: { verificationStatus: status } });
}
```

Every repository function takes an optional `tx` as its last parameter, defaulting to the singleton. This is what lets a service compose several repository calls into one transaction without the repository knowing.

### 1.5 `*.schema.ts`

Zod schemas for params, query and body. Response shapes live here too, so the API doc and the code cannot drift.

```ts
import { z } from 'zod';

export const companyIdParam = z.object({ companyId: z.string().uuid() });

export const createCompanyBody = z.object({
  legalName:   z.string().trim().min(2).max(200),
  displayName: z.string().trim().min(2).max(120),
  description: z.string().trim().max(4000).optional(),
  industry:    z.nativeEnum(Industry).optional(),
  sizeBand:    z.nativeEnum(CompanySizeBand).optional(),
  website:     z.string().url().startsWith('https://').max(500).optional(),
  foundedYear: z.number().int().min(1800).max(new Date().getFullYear()).optional(),
}).strict();          // ← unknown keys are an error, not silently dropped

export const updateCompanyBody = createCompanyBody.partial();
```

`.strict()` on every body schema is deliberate: it turns a client typo into a `422` naming the field rather than a silently ignored update.

### 1.6 `*.policy.ts`

Pure predicates plus assertion wrappers. No I/O, no Prisma, no async.

```ts
const RANK: Record<CompanyRole, number> = {
  VIEWER: 0, HIRING_MANAGER: 1, RECRUITER: 2, ADMIN: 3, OWNER: 4,
};

export function hasCompanyRole(actor: Actor, companyId: string, min: CompanyRole): boolean {
  if (actor.platformRole === 'ADMIN') return true;
  const m = actor.memberships.find((x) => x.companyId === companyId);
  return m !== undefined && RANK[m.role] >= RANK[min];
}

export function canManageOpportunity(actor: Actor, opp: Opportunity): boolean {
  if (hasCompanyRole(actor, opp.companyId, 'RECRUITER')) return true;
  return opp.hiringManagerId === actor.userId
      && hasCompanyRole(actor, opp.companyId, 'HIRING_MANAGER');
}

export function assertCanManageOpportunity(actor: Actor, opp: Opportunity): void {
  if (!canManageOpportunity(actor, opp)) throw new ForbiddenError('OPPORTUNITY_FORBIDDEN');
}
```

Predicates are pure so they can be unit-tested exhaustively — every role × every action, including the denials.

### 1.7 `*.mapper.ts`

Entity → DTO. Two functions where a public surface exists. See §4.

---

## 2. The `Actor`

Built once by `authenticate` and passed by value into services. Services never receive `req`.

```ts
export interface Actor {
  userId: string;
  platformRole: 'BUILDER' | 'MENTOR' | 'PARTNER' | 'COMPANY_USER' | 'ADMIN';
  memberships: Array<{ companyId: string; role: CompanyRole }>;
}
```

`memberships` is loaded in one query at authentication time:

```sql
SELECT company_id, role FROM company_members
WHERE user_id = $1 AND status = 'ACTIVE'
```

so `requireCompanyRole` and every policy predicate are pure in-memory checks with no additional round trip.

---

## 3. State machines

Both state machines are declared as data, not as `if` chains, so the legal transitions are enumerable, testable, and impossible to disagree with the documentation.

```ts
// modules/proof/proof.state.ts
type Transition = {
  from: ProofStatus[];
  to: ProofStatus;
  actor: 'OWNER' | 'REVIEWER' | 'ADMIN';
  guard?: (proof: ProofWithRelations, input: unknown) => string[];   // returns unmet conditions
};

export const PROOF_TRANSITIONS = {
  submit:          { from: ['DRAFT', 'REVISION_REQUESTED'], to: 'SUBMITTED',          actor: 'OWNER',    guard: submissionGate },
  claim:           { from: ['SUBMITTED'],                   to: 'UNDER_REVIEW',       actor: 'REVIEWER' },
  release:         { from: ['UNDER_REVIEW'],                to: 'SUBMITTED',          actor: 'REVIEWER' },
  verify:          { from: ['UNDER_REVIEW'],                to: 'VERIFIED',           actor: 'REVIEWER' },
  requestRevision: { from: ['UNDER_REVIEW'],                to: 'REVISION_REQUESTED', actor: 'REVIEWER', guard: requireReason },
  reject:          { from: ['UNDER_REVIEW'],                to: 'REJECTED',           actor: 'REVIEWER', guard: requireReason },
  feature:         { from: ['VERIFIED'],                    to: 'FEATURED',           actor: 'OWNER',    guard: featuredLimit },
  unfeature:       { from: ['FEATURED'],                    to: 'VERIFIED',           actor: 'OWNER' },
  archive:         { from: ['VERIFIED', 'FEATURED', 'REJECTED'], to: 'ARCHIVED',      actor: 'OWNER' },
} as const satisfies Record<string, Transition>;
```

One generic executor applies any transition:

```ts
async function applyTransition(name, proof, actor, input, tx) {
  const t = PROOF_TRANSITIONS[name];
  if (!t.from.includes(proof.status))
    throw new ConflictError('PROOF_INVALID_TRANSITION', { from: proof.status, to: t.to, allowedFrom: t.from });
  const unmet = t.guard?.(proof, input) ?? [];
  if (unmet.length) throw new ValidationError('PROOF_TRANSITION_BLOCKED', { unmet });

  const updated = await repo.setStatus(proof.id, t.to, tx);
  await repo.appendStatusEvent({ proofId: proof.id, from: proof.status, to: t.to,
                                 actorId: actor.userId, reason: input.reason ?? null }, tx);
  return updated;
}
```

Consequences worth stating: an invalid transition is always `409` with the same body shape; the status event is written in the same transaction as the status change, so they cannot diverge; and the transition table is exported and asserted against [`../workflows/proof-lifecycle.md`](../workflows/proof-lifecycle.md) in a test.

`ARCHIVED → restore` is the one transition that is not a constant: the target is read from the most recent `ProofStatusEvent` before the archive.

The application pipeline uses the identical mechanism with `APPLICATION_TRANSITIONS`, plus an ordinal check for forward-skip and single-step-backward rules.

---

## 4. Mappers and public projections

```ts
export function toProofDto(p: ProofWithRelations) {
  return {
    id: p.id, slug: p.slug, title: p.title, summary: p.summary, description: p.description,
    status: p.status, skillCategory: toSkillCategoryDto(p.skillCategory),
    skills: p.skills.map(toSkillDto), evidence: p.files.map(toEvidenceDto),
    roleTitle: p.roleTitle, challenge: p.challenge, contribution: p.contribution, outcome: p.outcome,
    createdAt: p.createdAt, updatedAt: p.updatedAt,
    submittedAt: p.submittedAt, verifiedAt: p.verifiedAt,
    review: p.latestReview ? toReviewDto(p.latestReview) : null,   // owner-visible
    metrics: { views: p.metrics?.viewCount ?? 0, saves: p._count.saves },
  };
}

export function toPublicProofDto(p: ProofWithRelations) {
  return {
    slug: p.slug, title: p.title, summary: p.summary, description: p.description,
    skillCategory: toSkillCategoryDto(p.skillCategory),
    skills: p.skills.map(toSkillDto),
    evidence: p.files.map(toPublicEvidenceDto),      // signed URL, no storage key
    roleTitle: p.roleTitle, challenge: p.challenge, contribution: p.contribution, outcome: p.outcome,
    verifiedAt: p.verifiedAt,
    author: toPublicAuthorDto(p.owner),
    metrics: { views: p.metrics?.viewCount ?? 0 },
  };
}
```

`toPublicProofDto` constructs a new literal with an explicit field list. It never spreads and never deletes. A field added to the Prisma model is absent from public output until someone adds it here in a reviewable diff.

Guarded by a key-set test:

```ts
it('public proof DTO exposes exactly the agreed fields', () => {
  expect(Object.keys(toPublicProofDto(fixture)).sort()).toEqual([
    'author','challenge','contribution','evidence','metrics','outcome',
    'roleTitle','skillCategory','skills','slug','summary','title','verifiedAt','description',
  ].sort());
});
```

Never public, in any response: reviewer notes, rejection reasons, storage keys, internal IDs of private rows, owner email or phone, draft content, or another applicant's data.

---

## 5. Pagination

Cursor-based everywhere. Offset pagination is not offered — it degrades on large tables and produces duplicates when rows shift between pages.

```ts
// lib/pagination.ts
export function encodeCursor(sortValue: string | Date, id: string): string {
  return Buffer.from(`${sortValue instanceof Date ? sortValue.toISOString() : sortValue}|${id}`)
    .toString('base64url');
}
export function decodeCursor(cursor: string): { sortValue: string; id: string } { /* … */ }
```

Every list query sorts on a **composite key ending in `id`**, which guarantees a total order and therefore stable paging:

```ts
const rows = await prisma.proof.findMany({
  where: { ownerId, ...(status && { status }), ...cursorWhere(cursor) },
  orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  take: limit + 1,                       // one extra row reveals hasMore without a count
});
const hasMore = rows.length > limit;
const items   = hasMore ? rows.slice(0, limit) : rows;
```

`limit` defaults to 20, maximum 100. Total counts are **not** returned on list endpoints — `COUNT(*)` on a large filtered table is the expensive part of the request. Where a count is genuinely needed (pipeline stage counts), it is its own endpoint backed by a single grouped query.

---

## 6. Slugs

```ts
export function slugify(input: string): string {
  return input.toLowerCase().normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
```

Uniqueness is enforced by a **database unique constraint**, not by a pre-check. The service attempts the insert and, on `P2002`, retries with a suffix:

```ts
for (let attempt = 0; attempt < 5; attempt++) {
  const candidate = attempt === 0 ? base : `${base}-${nanoid(6)}`;
  try { return await repo.create({ ...data, slug: candidate }); }
  catch (e) { if (!isUniqueViolation(e, 'slug')) throw e; }
}
throw new ConflictError('SLUG_GENERATION_FAILED');
```

A read-then-write check would race under concurrency; today's client-side `slugify()` has no uniqueness check at all.

Slug immutability: a proof's slug freezes at `VERIFIED`; a company's freezes on its first opportunity publish. Both are enforced in the service, and the old slug is never reused.

---

## 7. Idempotency

| Operation | Mechanism |
|---|---|
| Apply to an opportunity | unique `(opportunityId, builderId)` → second attempt returns `409` |
| Save a proof | unique `(proofId, userId)` → upsert, always `204` |
| Accept an invitation | token consumed inside the transaction; replay returns `410` |
| Record a view | unique `(proofId, viewerHash, day)` → duplicate is a silent no-op |
| Attach a proof | unique `(applicationId, proofId)` |
| Complete an upload | `StorageObject.status` guards re-entry |

Nothing relies on an `Idempotency-Key` header. Every non-idempotent operation has a natural key that makes it safe.

---

## 8. Concurrency

| Hazard | Mitigation |
|---|---|
| Two reviewers claim the same proof | conditional update `WHERE id = ? AND status = 'SUBMITTED'`; zero rows affected → `409` |
| Two admins decide the same verification | same conditional-update pattern on `verificationStatus` |
| Ownership transfer racing a member removal | one transaction, and the partial unique index on `(companyId) WHERE role='OWNER'` is the final backstop |
| Concurrent stage changes | `updatedAt` supplied as an optimistic-concurrency token on stage transitions; a stale token → `409` |
| Featured-limit race | `COUNT` and `UPDATE` in one transaction at `SERIALIZABLE` for this operation only |

The pattern throughout is **let the database arbitrate**. Application-level check-then-act is used nowhere for uniqueness or capacity.

---

## 9. Audit log

```ts
interface AuditEntry {
  actorId: string | null;          // null for system actions
  action: string;                  // 'company.verification.approved' — dot-namespaced
  entityType: string;              // 'Company'
  entityId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  metadata?: Record<string, unknown>;   // requestId, ip, userAgent
}
```

Written **in the same transaction as the change**, so an audit entry cannot exist for a rolled-back change, and a change cannot exist without its entry.

Audited: every verification decision, suspension, role change, ownership transfer, member removal, opportunity publish/close/archive, edit to a published opportunity, proof status transition, application stage transition, and every admin action of any kind.

Not audited: reads, list queries, and failed authorization attempts (those are application logs, not domain records).

---

## 10. Testing

```
tests/
├── unit/          policies, mappers, state tables, validators — pure, no I/O
├── service/       services against in-memory repository fakes
├── integration/   supertest + testcontainers Postgres, migrated per suite
└── fixtures/      builders: aCompany(), aProof({ status: 'VERIFIED' }), anActor({ role })
```

Fixtures are **builders, not literals** — `aProof({ status: 'VERIFIED' })` — so adding a required field breaks one file rather than a hundred.

Integration tests run against a real PostgreSQL container. Constraints, partial indexes and `ON DELETE` behaviour are a substantial part of the design here; a mocked database would test nothing that matters.

**Every ticket's acceptance criteria map one-to-one onto named tests.** A ticket is not done when the code compiles; it is done when its ACs are green.

---

## 11. Performance targets

| Operation | Target (p95) | How |
|---|---|---|
| Proof list, 10k proofs for one builder | < 300 ms | index `(owner_id, status, created_at DESC, id DESC)` |
| Public proof directory, first page | < 250 ms | partial index on `status IN ('VERIFIED','FEATURED')` |
| Pipeline stage counts, 5k applications | < 200 ms | one `GROUP BY stage` over index `(opportunity_id, stage)` |
| Proof by slug | < 100 ms | unique index on `slug` |
| Login | < 400 ms | argon2id tuned to ~250 ms — deliberately slow |

Every list endpoint is `EXPLAIN ANALYZE`-checked against seeded volume during its ticket. A sequential scan on a list endpoint fails review.

---

## 12. Dependencies

```json
{
  "dependencies": {
    "@prisma/client": "^5.22.0",
    "argon2": "^0.41.1",
    "cors": "^2.8.5",
    "express": "^4.21.2",
    "express-rate-limit": "^7.4.1",
    "helmet": "^8.0.0",
    "jsonwebtoken": "^9.0.2",
    "nanoid": "^5.0.9",
    "pino": "^9.5.0",
    "pino-http": "^10.3.0",
    "zod": "^3.24.1",
    "@aws-sdk/client-s3": "^3.700.0",
    "@aws-sdk/s3-request-presigner": "^3.700.0",
    "file-type": "^19.6.0",
    "node-cron": "^3.0.3"
  },
  "devDependencies": {
    "@testcontainers/postgresql": "^10.15.0",
    "@types/express": "^5.0.0",
    "@types/jsonwebtoken": "^9.0.7",
    "@types/node": "^22.10.2",
    "prisma": "^5.22.0",
    "supertest": "^7.0.0",
    "tsx": "^4.19.2",
    "typescript": "^5.7.2",
    "vitest": "^2.1.8"
  }
}
```

**No Firebase package appears anywhere.** `argon2` is chosen over bcrypt for memory-hardness; `file-type` performs the magic-byte inspection that makes the MIME allowlist meaningful.

---

## 13. TypeScript configuration

```jsonc
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "verbatimModuleSyntax": true,
    "paths": { "@/*": ["./src/*"] }
  }
}
```

`noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are both on. They are noisy, and they are exactly the settings that catch the `undefined`-shaped bugs this codebase's untyped predecessor was full of.
