# Feature — Proof Curation

**Requirements:** `PB-10`, `PB-11`, `PB-14`
**Tickets:** `204`, `205`
**API:** [`../../api/proofs.md`](../../api/proofs.md) §3, §6

---

## What it does

Lets a builder shape what their portfolio says. Two levers: **feature** a proof to pin it to the top, and **archive** one to take it out of public view without destroying the record. Plus **templates**, which shape a proof before it exists.

v2: *Featured Proofs* — "proofs pinned to the top of the portfolio". *Archived Proofs* — "proofs hidden from public view but kept on record". *Proof Templates* — "reusable starting formats for common proof types".

None of this existed. All three are v2 pages with no backing field, endpoint or data in the old system.

---

## Featured

`VERIFIED → FEATURED`, and back.

| Rule | Value |
|---|---|
| Reachable from | `VERIFIED` only |
| Limit | **6 per builder** |
| Reverts to | `VERIFIED` |
| Public | ✅ — same as `VERIFIED` |

Only a verified proof can be featured, because featuring is a display decision about something already credible. Featuring a draft would let a builder promote unreviewed work to the top of their portfolio.

### Why six

A portfolio where everything is featured is a portfolio where nothing is. Six fits a standard grid and forces a real choice. The limit is enforced server-side and named in the error:

```json
{ "code": "PROOF_FEATURED_LIMIT_REACHED", "details": { "limit": 6, "current": 6 } }
```

The count-and-update runs in one `SERIALIZABLE` transaction — for this operation only — so two concurrent feature requests cannot both see five.

---

## Archived

`VERIFIED`, `FEATURED` or `REJECTED` → `ARCHIVED`, and back.

| Rule | Value |
|---|---|
| Reachable from | `VERIFIED`, `FEATURED`, `REJECTED` |
| Public | ❌ — immediately removed from every listing |
| Evidence | **retained** |
| Restores to | the pre-archive state |

### Archiving is not deleting

"Hidden from public view but kept on record" is the whole point. Evidence stays, the review history stays, and an application that attached the proof keeps its snapshot. A builder who archives a proof is retiring it, not erasing it.

Archiving a `FEATURED` proof **frees a featured slot**.

### Restore reads the log

There is no `previousStatus` column. Restore reads the most recent `ProofStatusEvent` before the archive and returns the proof there.

Storing a `previousStatus` would mean a second field that can disagree with the log. The log already knows.

If the pre-archive state was `FEATURED` and all six slots are now full, the proof restores to `VERIFIED` with:

```json
{ "meta": { "downgradedFromFeatured": true } }
```

Failing the restore because a slot is full would be worse than restoring one level down.

### Rejected proofs can be archived

A rejected proof is not public and cannot become one, so archiving it changes no visibility. It changes the *list* it appears in — the builder tidies their workspace without the record disappearing. This is the only way to clear a rejection out of the active view, and it is deliberate: it cannot be deleted.

---

## Templates

A template is a named structure: a description of when to use it, ordered prompts for the narrative fields, and a suggested evidence checklist.

Three seeded, matching the Detailed PDF's "project write-up, case study, code sample":

| Slug | Best for | Prompts |
|---|---|---|
| `project-write-up` | a delivered project with a measurable result | challenge · contribution · outcome · tools |
| `case-study` | analysis or strategy work | context · approach · results · learnings |
| `code-sample` | a repository or technical artefact | problem · design decisions · trade-offs · testing |

```json
{
  "field": "outcome",
  "prompt": "What changed as a result?",
  "hint": "A number is stronger than an adjective."
}
```

The prompts are the feature. An empty textarea labelled "Outcome" produces "It went well"; a prompt saying a number beats an adjective produces "Reduced blended CAC by 38%". That difference is the difference between a portfolio and a proof.

Templates are read-only to builders and platform-owned. Admin CRUD belongs to the Content Management module. `templateId` is recorded on the proof for analytics — which templates produce proofs that get verified — and has no other effect.

---

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | a `VERIFIED` proof | featured | `FEATURED`, `featuredAt` set, one status event |
| AC-2 | a `DRAFT` proof | featured | `409 PROOF_INVALID_TRANSITION` with `allowedFrom: ["VERIFIED"]` |
| AC-3 | a builder with 6 featured proofs | a 7th is featured | `422` with `limit: 6, current: 6` |
| AC-4 | a builder with 5 featured proofs | two feature requests race | one `200`, one `422` — never 7 |
| AC-5 | a `FEATURED` proof | unfeatured | `VERIFIED`, `featuredAt` null, slot freed |
| AC-6 | a `FEATURED` proof | archived | `ARCHIVED`, gone from public listings, slot freed |
| AC-7 | an archived proof | its slug is requested publicly | `404` |
| AC-8 | an archived proof | inspected by its owner | evidence rows and storage objects intact |
| AC-9 | a proof archived from `FEATURED`, 5 slots used | restored | `FEATURED` |
| AC-10 | a proof archived from `FEATURED`, 6 slots used | restored | `VERIFIED` with `meta.downgradedFromFeatured: true` |
| AC-11 | a proof archived from `VERIFIED` | restored | `VERIFIED` |
| AC-12 | a `REJECTED` proof | archived | `ARCHIVED`; restoring returns it to `REJECTED` |
| AC-13 | a `DRAFT` proof | archived | `409` |
| AC-14 | an archived proof attached to an application | viewed by the company | the snapshot renders with `proofAvailable: false` |
| AC-15 | a non-owner | features or archives someone else's proof | `404` |
| AC-16 | `GET /proof-templates` | called | three active templates, ordered, each with prompts and a checklist |
| AC-17 | a proof created from a template | inspected | `templateId` recorded; the proof is otherwise ordinary |
| AC-18 | a deactivated template | listed | absent; proofs created from it are unaffected (`SetNull`) |

---

## Out of scope

Portfolio section ordering beyond featured/not · custom portfolio layouts · per-proof visibility overrides (visibility follows status) · builder-authored templates · template versioning.
