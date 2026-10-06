# Ticket 006 — Audit Log

**Complexity:** S · **Order:** 7 · **Dependencies:** `001`

---

## Objective

Build the shared `AuditLog` write path every subsequent state-changing ticket calls into. Establishes the pattern: an audit entry is written **in the same transaction** as the change it records, so an entry can never exist for a rolled-back change and a change can never exist without its entry.

The old system had no audit trail of any kind.

## Scope

**In:** `audit_logs` table, the `auditService.record()` function, the transaction-participation pattern.

**Out:** an admin-facing audit log *viewer* endpoint (that belongs to a future Super Admin / Moderation module — this ticket only builds the write path and a minimal read-by-entity endpoint for debugging).

## Dependencies

`001` (entries reference `actorId` → `users`).

## Backend tasks

1. `modules/audit/audit.service.ts` exposing:
   ```ts
   record(entry: {
     actorId: string | null; action: string; entityType: string; entityId: string;
     before?: Record<string, unknown>; after?: Record<string, unknown>;
     metadata?: Record<string, unknown>;
   }, tx?: Prisma.TransactionClient): Promise<void>
   ```
2. **Every** call site passes the enclosing transaction's `tx` — this ticket's tests must include a case proving a rollback discards the audit entry too.
3. `action` naming convention: dot-namespaced, `<entity>.<action>[.<qualifier>]` — e.g. `company.verification.approved`, `proof.review.rejected`. Document the convention in the module README so later tickets stay consistent.
4. A minimal `GET /audit-logs?entityType=&entityId=` for platform admins — read-only, paginated, no filtering UI expected yet.

## Database tasks

Migration `04_audit_log` per [`../database/migrations.md`](../database/migrations.md) §2:

- `audit_logs` (actorId FK→SetNull, action, entityType, entityId, before Json?, after Json?, metadata Json?, createdAt)
- Indexes: `(entityType, entityId, createdAt)`, `(actorId, createdAt)`, `(action, createdAt)`.

## API tasks

`GET /audit-logs?entityType=&entityId=&limit=&cursor=` — platform `ADMIN` only.

## Validation rules

`entityType`/`entityId` required together if either is present. `limit`/`cursor` per standard pagination conventions.

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a service method wraps a change and an audit call in `prisma.$transaction` | the change succeeds | exactly one `audit_logs` row exists for it |
| AC-2 | the same transaction | a later step inside it throws | **no** audit row exists — the whole transaction rolled back |
| AC-3 | a user deleted after being an actor on several audit entries | the entries are queried | `actorId` is `null` on those rows (SetNull), entries otherwise intact |
| AC-4 | `GET /audit-logs?entityType=Company&entityId=<id>` | called by a non-admin | `403` |
| AC-5 | the same call | by a platform admin | returns entries newest-first, cursor-paginated |

## Notes for the implementer

This ticket is pure plumbing with one important discipline to enforce going forward: **every ticket from `100`+ / `200`+ that changes state must call `auditService.record()` inside its own transaction.** Flag any PR that mutates a verification status, role, publish/close/archive action, or lifecycle transition without an accompanying audit call — per [`../business-rules.md`](../business-rules.md) BR-97, this is not optional per-feature, it's a blanket requirement.
