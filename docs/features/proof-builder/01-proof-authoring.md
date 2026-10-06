# Feature — Proof Authoring

**Requirements:** `PB-01`, `PB-02`, `PB-03`, `PB-04`, `PB-05`
**Tickets:** `200`, `201`
**API:** [`../../api/proofs.md`](../../api/proofs.md) §1–2

---

## What it does

A builder turns a piece of real work into a structured, evidenced record. Authoring covers everything before the work is shown to a reviewer: creating the draft, describing the work, attaching evidence, editing, and deleting.

v2 describes this as *Create Proof* — "wizard to start a new proof: pick a skill, attach evidence, describe the outcome" — and *Draft Proofs* — "proofs saved but not yet submitted for review".

---

## The shape of a proof

A proof is not a portfolio item. A portfolio item shows *what was made*; a proof answers *what problem existed, what this person did, and what changed*. That structure is what makes it evaluable against a standard rather than admired.

| Group | Fields | Required |
|---|---|:-:|
| Identity | `title`, `summary` | ✅ |
| Substance | `description` | ✅ |
| Narrative | `roleTitle`, `challenge`, `contribution`, `outcome` | — |
| Context | `timelineStart`, `timelineEnd`, `tools` | — |
| Taxonomy | `skillCategoryId`, `skills` | ✅ |
| Evidence | files and links | ✅ at submit |

`summary` is one line, used on cards and in the directory. `description` carries the detail. The four narrative fields are optional at draft but are what a reviewer reads first, and templates exist to prompt for them.

### The builder chooses the category

`skillCategoryId` is required and is picked by the builder. This is a deliberate correction: the old create form never asked. It silently used the first enrolled program's category and fell back to `"programming"` when there was none, so a marketing proof from an unenrolled user was filed under programming.

### Skills are taxonomy references

`skills` are IDs from the shared taxonomy, 1–12 of them. The old form took a comma-separated string and split it, so `Next.js`, `NextJS` and `next js` were three unrelated skills and no skill-based query could work.

---

## Evidence

Files and links are one ordered list. The UI presents them together, so the data models them together: one `ProofFile` row per item, distinguished by `kind`.

| | Files | Links |
|---|---|---|
| Types | pdf, png, jpeg, webp, zip, docx, pptx, xlsx | any `https` URL |
| Limits | 25 MB each, 100 MB per proof | — |
| Combined limit | 20 items per proof | |

**`https` only.** `http`, `javascript:`, `data:` and `file:` are rejected, because evidence links render as anchors on public pages.

### The upload flow, and why it changed

Uploads are presigned and go directly to storage. The proof must exist first, because its ID is part of the storage key.

The old client uploaded *before* creating the proof, passing the literal string `"draft"` as the proof ID:

```tsx
uploadProofFile(profile.id, "draft", file)   // proofs/{uid}/draft/{fileName}
```

Every upload a user ever made landed in one folder, and two proofs with a same-named file silently overwrote each other. Making the proof ID a path parameter makes that unrepresentable.

### MIME is verified, not trusted

After the direct upload, the server reads the first 4 KB and checks the magic bytes against the declared type. A `.exe` renamed to `.pdf` with `Content-Type: application/pdf` is rejected at that point.

The old system enforced size in `storage.rules` and had **no MIME restriction at all**; the file input carried no `accept` filter either.

### Sizes are integers

`sizeBytes` is an integer from the storage `HEAD`. The old model stored `"6.4 MB"` — a display string — which is why no per-proof total could be computed and no quota enforced.

---

## Editing and deleting

| State | Edit | Delete |
|---|:-:|:-:|
| `DRAFT` | ✅ | ✅ |
| `REVISION_REQUESTED` | ✅ | ❌ |
| everything else | ❌ | ❌ |

Editing outside those two states is `409 PROOF_NOT_EDITABLE`, naming the current status. Deleting outside `DRAFT` is `409 PROOF_DELETE_NOT_ALLOWED`, with `details.alternative = "archive"`.

Only drafts delete because anything past draft may be referenced: a submitted proof is in a reviewer's queue, and a verified proof may be attached to a live application. Archiving is the answer for everything else, and it keeps the record.

Deleting a draft cascades to its evidence rows and removes the storage prefix — **after** the transaction commits, never inside it.

---

## Templates

A template pre-fills the authoring form with prompts for the narrative fields and a suggested evidence checklist. Three are seeded: Project Write-up, Case Study, Code Sample.

The template shapes the form; the resulting proof is an ordinary proof. `templateId` is recorded for analytics and has no ongoing effect.

---

## Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| AC-1 | an authenticated builder | they create a proof with valid fields | it exists at `DRAFT` with a unique slug and a `ProofStatusEvent(null → DRAFT)` |
| AC-2 | a create request with no `skillCategoryId` | submitted | `422`, naming the field — no silent default |
| AC-3 | a create request with 13 skills | submitted | `422` naming the limit of 12 |
| AC-4 | a create request with `<script>` in `description` | submitted | `422` — HTML is rejected, not sanitized |
| AC-5 | two proofs with the same title | created | both succeed with distinct slugs; the second is suffixed |
| AC-6 | a `DRAFT` proof | the owner edits it | succeeds |
| AC-7 | a `VERIFIED` proof | the owner edits it | `409 PROOF_NOT_EDITABLE` with `details.currentStatus` |
| AC-8 | a `DRAFT` proof | a different user edits it | `404` — not `403` |
| AC-9 | a `DRAFT` proof | the owner deletes it | `204`; evidence rows and storage objects are gone |
| AC-10 | a `VERIFIED` proof | the owner deletes it | `409` with `details.alternative = "archive"` |
| AC-11 | a 26 MB file | requested for upload | `413 FILE_TOO_LARGE` with `details.maxBytes` |
| AC-12 | a proof already holding 95 MB | a 10 MB file is requested | `422 PROOF_STORAGE_QUOTA_EXCEEDED` with current and limit |
| AC-13 | a proof with 20 evidence items | a 21st is attached | `422 PROOF_EVIDENCE_LIMIT_REACHED` |
| AC-14 | a PE binary named `report.pdf` | uploaded and completed | `422 FILE_CONTENT_MISMATCH` with `declared` and `detected` |
| AC-15 | a presigned URL that was never used | 61 minutes pass | the `PENDING` object and any bytes are swept |
| AC-16 | a link with scheme `javascript:` | attached | `422` |
| AC-17 | two proofs by the same builder, each with `report.pdf` | both uploaded | both exist independently; neither overwrites the other |
| AC-18 | evidence in an arbitrary order | reordered via `PATCH …/files/order` | the new order persists; a partial ID list is `422` |
| AC-19 | any create or update payload | containing `"status"` or `"slug"` | `422` — `.strict()` rejects the unknown key |

---

## Out of scope

Cover images beyond a single optional file · rich-text editing (Markdown only) · version history of draft content (only status transitions are logged) · collaborative authoring · importing from an external portfolio.
