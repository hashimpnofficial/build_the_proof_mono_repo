# Audit module

Shared `AuditLog` write path. Every subsequent state-changing ticket calls into
`audit.service.ts`'s `record()` — never writes to `audit_logs` directly.

## The transaction rule

`record()` must be called with the enclosing `Prisma.TransactionClient` as its
second argument, from inside the same `prisma.$transaction(...)` that makes the
change being recorded:

```ts
await prisma.$transaction(async (tx) => {
  await companyRepo.updateVerificationStatus(companyId, 'VERIFIED', tx);
  await auditService.record(
    {
      actorId: admin.id,
      action: 'company.verification.approved',
      entityType: 'Company',
      entityId: companyId,
      before: { status: 'PENDING' },
      after: { status: 'VERIFIED' },
    },
    tx,
  );
});
```

An entry can never exist for a rolled-back change, and a change can never exist
without its entry — both live or die together because they're the same
transaction. See `tests/integration/modules/audit/audit.service.test.ts` for the
rollback proof.

**Every ticket from `100`+/`200`+ that changes state must call `record()` inside
its own transaction** — per `business-rules.md` BR-97, this is a blanket
requirement, not opt-in per feature. Flag any PR that mutates a verification
status, role, publish/close/archive action, or lifecycle transition without an
accompanying audit call.

## Action naming convention

Dot-namespaced: `<entity>.<action>[.<qualifier>]`, lowercase.

```
company.verification.approved
company.verification.rejected
proof.review.rejected
proof.status.changed
member.role.changed
invite.accepted
```

- `<entity>` is the entity type being changed, lowercase singular (`company`, `proof`, `member`).
- `<action>` is the operation (`verification`, `status`, `role`, `created`, `deleted`).
- `<qualifier>` narrows it further when the action alone is ambiguous (`approved` vs `rejected`).

Keep it consistent with `entityType` on the same entry — `entityType: 'Company'`
pairs with a `company.*` action.

## What's out of scope here

An admin-facing audit log *viewer* (filtering UI, export, etc.) belongs to a
future Super Admin / Moderation module. This module only provides the write
path and `GET /audit-logs?entityType=&entityId=&limit=&cursor=` for debugging.
