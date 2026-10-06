# Authorization

Who may do what, and where it is enforced.

The system being replaced had **no server-side authorization**. Role checks were a client-side string compare, and the only real enforcement was 187 lines of `firestore.rules` — which contained no `company` branch at all and left several write paths open to any signed-in user. This document is the replacement, and it is deliberately stricter than what it replaces.

---

## 1. Two independent role dimensions

Conflating these is the most common way to get this wrong.

| Dimension | Lives on | Answers |
|---|---|---|
| **Platform role** | `User.role` | What kind of participant is this person on the platform? |
| **Company role** | `CompanyMember.role` | What may this person do *inside this specific company*? |

A user with platform role `COMPANY_USER` has no company powers until a `CompanyMember` row grants them, and those powers apply only to that company. A user may hold different roles at different companies.

### Platform roles

| Role | Who | Notes |
|---|---|---|
| `BUILDER` | student / skill-proof creator | The default for self-registration. Was `"user"` in the old model |
| `MENTOR` | reviewer / verifier | Can claim and decide proofs |
| `PARTNER` | institution staff | No capability in these two modules |
| `COMPANY_USER` | company staff | Powers come from `CompanyMember`, not from this role |
| `ADMIN` | platform operator | Full access. Was `"admin"` in data and `"super-admin"` in routing — see C-07 |

**A user can never change their own platform role.** `role` is stripped from every self-service update payload before it reaches the service. Only an `ADMIN` may change another user's role, and never their own. This is inherited directly from the Firestore profile field allowlist, which is the one authorization decision in the old system that was unambiguously right.

### Company roles

Ranked. A check for a minimum role passes for anything above it.

| Rank | Role | Summary |
|---:|---|---|
| 4 | `OWNER` | Everything, plus transfer ownership and delete the company. Exactly one per company |
| 3 | `ADMIN` | Everything except ownership transfer and granting `OWNER` |
| 2 | `RECRUITER` | Opportunities and the full pipeline. No company settings, no team management |
| 1 | `HIRING_MANAGER` | Pipeline actions, but **only** on opportunities where they are the named hiring manager |
| 0 | `VIEWER` | Read-only |

`HIRING_MANAGER` is deliberately out of the linear order for pipeline actions: it ranks below `RECRUITER` in general but gains resource-scoped power on its own opportunities. The policy function handles this explicitly rather than pretending the ranking covers it.

---

## 2. The `Actor`

Assembled once by `authenticate` and passed by value into services. Services never see `req`.

```ts
interface Actor {
  userId: string;
  platformRole: PlatformRole;
  memberships: Array<{ companyId: string; role: CompanyRole }>;
}
```

Memberships load in one query at authentication:

```sql
SELECT company_id, role FROM company_members WHERE user_id = $1 AND status = 'ACTIVE'
```

Every subsequent company-role check is therefore a pure in-memory lookup with no extra round trip — in contrast to Firestore, where `isAdmin()` cost a document read on **every rule evaluation**.

Memberships are **not** embedded in the JWT. Revoking someone's access must take effect immediately, not at the next token refresh.

---

## 3. Middleware

```ts
requireAuth                              // 401 if req.auth is null
requirePlatformRole('ADMIN')             // 403 unless the platform role matches
requireCompanyRole('RECRUITER')          // reads :companyId from params; 403 below the floor
requireProofOwner                        // reads :proofId; 403 unless owner (ADMIN bypasses)
requireSelf('userId')                    // 403 unless acting on your own record
optionalAuth                             // populates req.auth if a token is present, never rejects
```

`ADMIN` short-circuits `requireCompanyRole` and `requireProofOwner`. This is one line in one place, so there is exactly one admin bypass in the codebase and it is greppable.

Middleware is a **coarse gate**. Anything depending on the resource's state — is this proof in an editable status, is this company verified — is enforced in the service, because middleware would have to load the resource to know, and then the service would load it again.

---

## 4. Proof Builder authorization matrix

`—` denied · `✅` allowed · `✅*` allowed with a state condition

| Action | Anonymous | Authenticated (not owner) | Owner | Mentor | Admin |
|---|:-:|:-:|:-:|:-:|:-:|
| Create proof | — | — | ✅ | ✅ | ✅ |
| Read own proof, any status | — | — | ✅ | — | ✅ |
| Read `VERIFIED`/`FEATURED` proof | ✅ | ✅ | ✅ | ✅ | ✅ |
| Read `DRAFT`/`REJECTED`/`ARCHIVED` proof | — | — | ✅ | — | ✅ |
| Read `SUBMITTED` proof | — | — | ✅ | ✅ ¹ | ✅ |
| Read `UNDER_REVIEW` proof | — | — | ✅ | ✅ ² | ✅ |
| Update proof | — | — | ✅* `DRAFT`, `REVISION_REQUESTED` | — | ✅ |
| Delete proof | — | — | ✅* `DRAFT` only | — | ✅ |
| Attach / remove evidence | — | — | ✅* editable states | — | ✅ |
| Submit for review | — | — | ✅* `DRAFT`, `REVISION_REQUESTED` | — | — |
| Claim / release | — | — | — | ✅ | ✅ |
| Verify / request revision / reject | — | — | — | ✅ ² | ✅ |
| Feature / unfeature | — | — | ✅* ≤ 6 featured | — | ✅ |
| Archive / restore | — | — | ✅ | — | ✅ |
| Read evidence file | ✅* on a public proof | ✅* on a public proof | ✅ | ✅ ² | ✅ |
| Read reviewer notes | — | — | ✅ | ✅ ² | ✅ |
| Record a view | ✅ | ✅ | n/a ³ | ✅ | ✅ |
| Save a proof | — | ✅* public proofs | — ³ | ✅ | ✅ |

¹ Any mentor may list and read the queue of `SUBMITTED` proofs.
² Only the **claiming** mentor, or an admin.
³ Owners cannot inflate their own view or save counts; owner views are excluded from the metric.

### The rule that matters most

**A proof owner can never move their proof to `VERIFIED` or `FEATURED` by any route.** No endpoint accepts a status from the client. Status changes only through named transition endpoints, each guarded by an actor role in the transition table. This is the server-side form of the one Firestore rule that was genuinely load-bearing:

```
allow update: if … (isSignedIn() && resource.data.ownerId == request.auth.uid
                    && resource.data.status != 'Published'
                    && request.resource.data.status != 'Published') …
```

### Builder profile

| Action | Anonymous | Other user | Company member | Owner | Admin |
|---|:-:|:-:|:-:|:-:|:-:|
| Read profile, `PUBLIC` | ✅ | ✅ | ✅ | ✅ | ✅ |
| Read profile, `COMPANY_ONLY` | — | — | ✅ | ✅ | ✅ |
| Read profile, `PRIVATE` | — | — | — | ✅ | ✅ |
| Update own profile | — | — | — | ✅ | ✅ |
| Change `role` / `verificationStatus` / counts | — | — | — | **—** | ✅ ⁴ |
| Upload / read own resume | — | — | — | ✅ | ✅ |
| Read someone else's resume | — | — | **—** | — | ✅ |

⁴ An admin may change another user's role; never their own.

A resume is **never** readable by a company, even one the builder has applied to. If resume sharing with applied-to companies is wanted, it is a deliberate future feature with its own consent flow — not a side effect of applying. Recorded in [`../known-gaps.md`](../known-gaps.md).

---

## 5. Company authorization matrix

| Action | Anonymous | Authenticated non-member | VIEWER | HIRING_MANAGER | RECRUITER | ADMIN | OWNER | Platform ADMIN |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Read company (private view) | — | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Read public career page | ✅ ⁵ | ✅ ⁵ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Create company | — | ✅ | n/a | n/a | n/a | n/a | n/a | ✅ |
| Update details / branding / career page | — | — | — | — | — | ✅ | ✅ | ✅ |
| Manage offices | — | — | — | — | — | ✅ | ✅ | ✅ |
| List members | — | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Invite / revoke / remove member | — | — | — | — | — | ✅ | ✅ | ✅ |
| Change a member's role | — | — | — | — | — | ✅ ⁶ | ✅ | ✅ |
| Transfer ownership | — | — | — | — | — | — | ✅ | ✅ |
| Delete company | — | — | — | — | — | — | ✅ | ✅ |
| Submit / resubmit verification | — | — | — | — | — | ✅ | ✅ | ✅ |
| Approve / reject verification | — | — | — | — | — | **—** | **—** | ✅ |
| Suspend / reinstate | — | — | — | — | — | **—** | **—** | ✅ |
| Read verification documents | — | — | — | — | — | ✅ | ✅ | ✅ |
| Create / edit opportunity | — | — | — | — | ✅ | ✅ | ✅ | ✅ |
| Publish / close / archive opportunity | — | — | — | — | ✅ | ✅ | ✅ | ✅ |
| Read published opportunity | ✅ ⁵ | ✅ ⁵ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Read draft opportunity | — | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| List applications | — | — | ✅ | ✅ ⁷ | ✅ | ✅ | ✅ | ✅ |
| Move application stage | — | — | — | ✅ ⁷ | ✅ | ✅ | ✅ | ✅ |
| Reject application | — | — | — | ✅ ⁷ | ✅ | ✅ | ✅ | ✅ |
| Read attached proof | — | — | ✅ | ✅ ⁷ | ✅ | ✅ | ✅ | ✅ |
| Apply to an opportunity | — | ✅ ⁸ | **—** | **—** | **—** | **—** | **—** | — |

⁵ Only when the company is `VERIFIED`, not suspended, and the resource is published.
⁶ An `ADMIN` may not grant or revoke `OWNER`.
⁷ Only on opportunities where they are the named `hiringManagerId`.
⁸ Platform role `BUILDER` only, and never to a company they are a member of.

### A company can never verify itself

Approve, reject, suspend and reinstate are **platform `ADMIN` only**. No company role reaches them, including `OWNER`. If self-verification were possible the status would carry no signal at all.

---

## 6. Public-endpoint gates

Public endpoints are the highest-risk surface, so their conditions are stated as explicit SQL predicates that appear in exactly one place each.

| Endpoint | Predicate |
|---|---|
| `GET /public/proofs` | `proof.status IN ('VERIFIED','FEATURED') AND owner.status = 'ACTIVE'` |
| `GET /public/proofs/:slug` | as above; anything else → **`404`, never `403`** |
| `GET /public/builders/:username` | `profile.visibility = 'PUBLIC'` (or `COMPANY_ONLY` with an authenticated company member) `AND user.status = 'ACTIVE'` |
| `GET /public/opportunities` | `opportunity.status = 'PUBLISHED' AND company.verificationStatus = 'VERIFIED' AND company.isSuspended = false` |
| `GET /public/companies/:slug` | `company.verificationStatus = 'VERIFIED' AND NOT company.isSuspended AND company.isCareerPageLive` |

**`404`, not `403`, for private resources.** A `403` confirms that the resource exists, which leaks the existence of drafts and of rejected companies. `403` is used only where the caller is already known to be entitled to know the resource exists — for example, a `VIEWER` attempting a write inside their own company.

Suspension is applied as a **join predicate**, not as a bulk status rewrite. Suspending a company hides its opportunities instantly and reinstating restores them with no per-record write (AC-5, AC-6 in the Company PRD).

---

## 7. Error semantics

| Situation | Status | Code |
|---|---|---|
| No token, or an invalid/expired one, on a protected route | `401` | `UNAUTHENTICATED` |
| Authenticated but lacking the role | `403` | `FORBIDDEN` |
| Authenticated but not a member of the company | `403` | `COMPANY_FORBIDDEN` |
| Private resource, caller not entitled to know it exists | `404` | `NOT_FOUND` |
| Right role, wrong resource state | `409` | e.g. `PROOF_INVALID_TRANSITION` |
| Right role, right state, failed a business precondition | `422` | e.g. `PROOF_TRANSITION_BLOCKED` |

A `403` body never explains *which* role would have been sufficient. The message is `"You do not have permission to perform this action."` — enumerating the required role tells an attacker what to obtain.

---

## 8. What was deliberately not ported

Three Firestore rules were security holes, not business rules. They existed only because Firestore cannot run server-side logic.

| Old rule | Hole | Replacement |
|---|---|---|
| `proofs`: any signed-in user may update `['likes']` on a published proof | Anyone could set any proof's like count to any value, repeatedly | `POST /proofs/:id/save`, unique on `(proofId, userId)`. The count is **derived**, never stored, never writable |
| `programs`: any signed-in user may update `['enrollments','updatedAt']` | Anyone could inflate any program's enrollment count | Out of module scope; the pattern is banned — no counter is ever client-writable |
| `batches`: any signed-in user may update `['enrolledCount','status']` | Anyone could fill or close any batch | Same |
| `notifications`: `allow create: if isSignedIn()` | Anyone could send a notification to anyone | Out of module scope; notifications will be server-emitted only |
| `proofs` read: bare `isMentor()` | **Every mentor could read every proof**, including other builders' drafts | Mentors read `SUBMITTED` proofs and proofs they have claimed. Nothing else |

**No counter in this system is ever writable by a client.** Views, saves and stage counts are derived by query or incremented server-side with an atomic operation after a server-side authorization and rate-limit check.

---

## 9. Testing authorization

Policy functions are pure, so they are tested exhaustively rather than representatively.

```ts
describe('canManageOpportunity', () => {
  const cases: Array<[CompanyRole | null, boolean, boolean]> = [
    // role,            isNamedHiringManager, expected
    [null,              false, false],
    ['VIEWER',          false, false],
    ['VIEWER',          true,  false],
    ['HIRING_MANAGER',  false, false],
    ['HIRING_MANAGER',  true,  true ],
    ['RECRUITER',       false, true ],
    ['ADMIN',           false, true ],
    ['OWNER',           false, true ],
  ];
  it.each(cases)('role=%s hm=%s → %s', (role, isHm, expected) => {
    expect(canManageOpportunity(actorWith(role), oppWith(isHm))).toBe(expected);
  });
});
```

**Every matrix cell in §4 and §5 has a test, and the denials are tested as carefully as the grants.** A permissive bug is invisible until it is exploited; only a denial test catches it.

Integration tests additionally assert that:

- every private endpoint returns `401` with no token;
- every private endpoint returns `403` or `404` with a valid token belonging to the wrong actor;
- every public endpoint's response passes the key-set assertion on its public mapper.
