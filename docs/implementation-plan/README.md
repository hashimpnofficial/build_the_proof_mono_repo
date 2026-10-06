# Implementation Roadmap

36 tickets. Each is independently executable by a human or an AI agent from its own file plus its declared dependencies — no ticket requires re-reading the source repos or the design documents to implement.

**Read before starting any ticket:** [`../architecture/backend-overview.md`](../architecture/backend-overview.md) (layering rules) and [`../architecture/technical-design.md`](../architecture/technical-design.md) (file contracts every module follows). Every ticket assumes these conventions without restating them.

---

## Ticket numbering

| Range | Group |
|---|---|
| `000`–`006` | Foundation — shared infrastructure both modules depend on |
| `100`–`123` | Company Management |
| `200`–`212` | Proof Builder |
| `300`–`303` | Integration and Firebase decommission |

---

## Dependency graph

```
000 backend bootstrap
 │
 ├──▶ 001 auth & identity
 │      │
 │      ├──▶ 002 RBAC middleware
 │      ├──▶ 003 validation & error contract
 │      └──▶ 004 file storage
 │
 ├──▶ 005 skill taxonomy  (parallel to 001)
 └──▶ 006 audit log       (parallel to 001)

── once 001+002+003+004+005+006 are done ──

COMPANY BRANCH                          PROOF BRANCH
100 company entity                      200 proof entity CRUD
 │                                        │
 ├─▶ 101 profile & branding               ├─▶ 201 evidence files & links (needs 004)
 ├─▶ 102 offices                          ├─▶ 205 proof templates
 │                                        │
 103 members & invites (needs 100)        202 submit gate (needs 200, 201)
  │                                        │
  ├─▶ 104 recruiter permissions            ├─▶ 203 review transitions
  └─▶ 105 verification (needs 102)          │    │
       │                                    │    └─▶ 204 featured & archived
       └─▶ 106 admin directory              │
                                            206 listing & filters (needs 200)
110 opportunity CRUD (needs 100,101,102)    │
 │                                          ├─▶ 207 public directory (needs 203)
 └─▶ 111 opportunity lifecycle (needs 105)  └─▶ 208 analytics (needs 203)
      │
      └─▶ 112 opportunity listing          210 builder profile (needs 001)
                                             │
120 application create                      ├─▶ 211 public portfolio & privacy
 (needs 110/111, 200/203 — proof seam)      └─▶ 212 resume (needs 004)
 │
 ├─▶ 121 pipeline transitions
 │    │
 │    ├─▶ 122 company application views
 │    └─▶ 123 builder application mirror

── once 120 (Company) AND 203 (Proof) are both done ──

300 proof-attachment rules on applications
 │
 └─▶ 302 Firebase decommission
      │
      └─▶ 303 Firestore → Postgres data migration
```

### Reading the graph

- An arrow means "must be merged and passing before this ticket starts," not "must be assigned to the same person."
- The Company and Proof branches have **no dependency on each other** until ticket `120`, which needs `getAttachableProof()` from the Proof module (available after `203`) and a company/opportunity to apply to (available after `110`/`111`). Everything above that line in each branch can be built in parallel by two independent tracks.
- `300`–`303` are cleanup/integration tickets that only make sense once both feature branches are functionally complete.

---

## Suggested implementation order

A single sequential track, respecting every dependency above, front-loading what unblocks the most parallel work:

| Order | Ticket | Why here |
|---:|---|---|
| 1 | `000` | nothing else can start without a server |
| 2 | `001` | every other module needs `Actor` |
| 3 | `002` | authorization is needed by every subsequent ticket |
| 4 | `003` | validation contract needed by every subsequent ticket |
| 5 | `004` | file storage needed by `201`, `212`, `101` (logo), `105` (docs) |
| 6 | `005` | skill taxonomy needed by `200`, `210`, `110` |
| 7 | `006` | audit log needed by every state-changing ticket from here on |
| 8 | `100` | company entity — unblocks the whole Company branch |
| 9 | `200` | proof entity — unblocks the whole Proof branch |
| 10 | `101` | | 
| 11 | `201` | |
| 12 | `102` | |
| 13 | `205` | |
| 14 | `103` | |
| 15 | `202` | |
| 16 | `104` | |
| 17 | `203` | unblocks `204`, `207`, `208`, and — critically — the seam for `120` |
| 18 | `105` | |
| 19 | `204` | |
| 20 | `106` | |
| 21 | `206` | |
| 22 | `110` | |
| 23 | `207` | |
| 24 | `210` | |
| 25 | `111` | |
| 26 | `208` | |
| 27 | `211` | |
| 28 | `112` | |
| 29 | `212` | |
| 30 | `120` | **first ticket needing both branches** — the module seam |
| 31 | `121` | |
| 32 | `122` | |
| 33 | `123` | |
| 34 | `300` | proof-attachment rules, now that both sides exist fully |
| 35 | `302` | Firebase removal — do this only once nothing depends on it |
| 36 | `303` | data migration — last, since it needs the target schema fully stable |

**With two implementers:** one takes the Company branch starting at `100`, the other takes the Proof branch starting at `200`, both after finishing `000`–`006` together. They converge at `120`.

---

## Complexity legend

| Marker | Meaning |
|---|---|
| **S** | under a day. Single model, few endpoints, no new cross-cutting concern |
| **M** | 1–3 days. Multiple endpoints, a state machine slice, or a new external integration |
| **L** | 3–5 days. A full state machine, a security-sensitive seam, or heavy concurrency handling |

## Complexity summary

| Ticket | Title | Complexity |
|---|---|:-:|
| 000 | Backend bootstrap | S |
| 001 | Auth & identity | M |
| 002 | RBAC middleware | M |
| 003 | Validation & error contract | S |
| 004 | File storage | M |
| 005 | Skill taxonomy | S |
| 006 | Audit log | S |
| 100 | Company entity & slug | S |
| 101 | Profile & branding | S |
| 102 | Offices | S |
| 103 | Members & invites | M |
| 104 | Recruiter permissions | S |
| 105 | Verification workflow | M |
| 106 | Admin company directory | S |
| 110 | Opportunity CRUD | M |
| 111 | Opportunity lifecycle | M |
| 112 | Opportunity types, filters & public listing | S |
| 120 | Application create | M |
| 121 | Pipeline stage transitions + history | L |
| 122 | Company-side application views & bulk actions | M |
| 123 | Builder-side application mirror | S |
| 200 | Proof entity CRUD | M |
| 201 | Evidence files & links | M |
| 202 | Submit gate | S |
| 203 | Review transitions | L |
| 204 | Featured & archived | M |
| 205 | Proof templates | S |
| 206 | Builder listing, filters, pagination | S |
| 207 | Public proof directory & slug pages | M |
| 208 | Proof analytics counters | M |
| 210 | Builder profile | M |
| 211 | Public portfolio & profile strength | M |
| 212 | Resume upload | S |
| 300 | Proof-attachment rules on applications | M |
| 302 | Firebase decommission | M |
| 303 | Firestore → Postgres data migration | L |

**Total: 5 L, 16 M, 15 S.**

---

## Cross-references

| Doc | Use when |
|---|---|
| [`../database/schema.prisma`](../database/schema.prisma) | implementing any Database task |
| [`../api/`](../api/) | implementing any API task — request/response shapes are copy-ready |
| [`../workflows/proof-lifecycle.md`](../workflows/proof-lifecycle.md) | tickets `202`–`204` |
| [`../workflows/application-pipeline.md`](../workflows/application-pipeline.md) | tickets `120`–`123` |
| [`../business-rules.md`](../business-rules.md) | any ticket — find rules by requirement ID |
| [`../validation-rules.md`](../validation-rules.md) | any ticket with request validation |
| [`../architecture/authorization.md`](../architecture/authorization.md) | any ticket with role-gated endpoints |

## Definition of done, every ticket

- [ ] Every endpoint listed in the ticket exists and matches its API doc exactly
- [ ] Every acceptance criterion in the ticket has a named, passing test
- [ ] Every business rule the ticket claims to enforce has a test proving the rejection case, not just the success case
- [ ] `npx prisma validate` passes if the ticket touches the schema
- [ ] No `console.log`; logging goes through the shared logger
- [ ] No endpoint returns a field not present in its documented response shape
