# Proof Canvas and Showcase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Builders place their work on one page, and every viewer sees that same page.

**Architecture:** New block types extend the existing `contentBlocks` JSON. A pure module (`lib/proof-blocks.ts`) turns any proof, old or new, into one ordered list; one showcase component renders it in all three apps. The editor is a canvas over that same list, with an upload queue and a save queue kept outside React so they can be tested.

**Tech Stack:** Express, Prisma, zod, vitest; Next 15, React 19, Astryx 0.7.17, Tailwind 4, node:test; Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-proof-canvas-showcase-design.md`

## Global Constraints

- No database migration and no new dependency.
- Limits: 20 files per proof, 25MB each, 100MB total, 100 blocks, 2 to 10 images per grid.
- A published or featured proof is only written when the builder presses Update.
- New proofs start `PRIVATE`.
- Links must be `https://`.
- Astryx components for structure, token-backed Tailwind utilities for style. No typed-in font sizes or weights other than 400, 500 and 600.
- Every control is at least 44px on touch and works from the keyboard.
- `components/proof-showcase.tsx` and `lib/proof-blocks.ts` are identical in `proof-builder`, `public` and `company`.

## Review Focus

1. Typing while a save is running: the newer text must be saved next, never overwritten. (Task 4)
2. An old proof with files, links and blocks: everything appears once, in order. (Task 2)
3. An upload on a live proof that is then abandoned: the public page must not change. (Tasks 2, 6)
4. A grid where only one image uploads: it is saved as a single image, not rejected. (Task 2)
5. Removing a block by accident: Undo restores it with its file. (Task 6)

---

### Task 1: Backend blocks

**Files:** modify `backend/src/modules/proof/proof.schema.ts`, `proof.service.ts`, `backend/src/lib/media.ts`. Test: create `backend/src/modules/proof/__tests__/canvas-blocks.test.ts`.

**Produces:** block types as in the spec table; `blockObjectIds(block: unknown): string[]` exported from `proof.schema.ts`.

- [x] Write failing tests: schema accepts each new type and rejects a grid of 1 or 11, an http link and unknown keys; `updateProof` rejects a grid whose second item is another person's file or a PDF, and a `file` block pointing at an image; `assertPublishable` passes with only a READY grid, only a link, or only a text heading, and fails while a grid file is PENDING; `removeEvidence` refuses a file used in a grid; `withProofMedia` signs grid items and file blocks.
- [x] Run `npx vitest run src/modules/proof/__tests__/canvas-blocks.test.ts`. Expect failures.
- [x] Implement. Rerun with `npx vitest run src/modules/proof src/lib`, then `npm run typecheck` and `npm run lint`. Expect all to pass (`proof-curation.test.ts` needs Docker).
- [x] Commit: `feat(proof): grid, file and link blocks`.

### Task 2: Shared block rules

**Files:** create `proof-builder/lib/proof-blocks.ts` and copy to `public/lib`, `company/lib`. Tests: create `proof-builder/tests/proof-blocks.test.cjs` and `proof-builder/tests/showcase-copies.test.cjs`.

**Produces:**
- `type ShowBlock` (union of the spec's blocks, each with `id`, plus display fields `src`, `name`, `mimeType`, `sizeBytes`)
- `composeBlocks(proof: { contentBlocks?: unknown; files?: ProofFileLike[] }): ShowBlock[]`
- `isCanvasLayout(blocks: { id: string }[]): boolean`, `CANVAS_ID_PREFIX = "c-"`
- `hasWork(block: ShowBlock): boolean`

- [x] Write failing tests: an old proof lists blocks, then unplaced files and links, with nothing repeated (files by `objectId`, links by `url`); a canvas proof ignores an unplaced file; an unknown block type is skipped; files become image, video, file or link blocks by type.
- [x] Run `npm test` in `proof-builder`. Expect failures.
- [x] Implement and copy. Rerun. Expect a pass, apart from the known company font test.
- [x] Commit: `feat(ui): one ordered list for every proof`.

### Task 3: Showcase component and four pages

**Files:** create `components/proof-showcase.tsx` (three copies). Modify `proof-builder/components/portal/portal-pages.tsx` (`OwnerProofPage`), `social-pages.tsx` (`ExploreProofPage`), `public/components/public/public-pages.tsx` (`ProofDetailPage`), `company/components/portal/builder-proof-page.tsx`, `applications-page.tsx`, `portfolio-elements.tsx` (count blocks, not files). Remove styles nothing uses.

**Consumes:** Task 2. **Produces:** `ProofShowcase({ proof, owner, actions, notice?, back?, footer?, more? })` and `ProofBlocks({ blocks })`.

- [x] Build the component: container queries, so the editor's preview can show a phone layout.
- [x] Switch the pages. Keep view counting, bookmarks, report, snapshot rules and permissions as they are.
- [x] Per app run `npm run typecheck && npm run lint && npm test`. Expect a pass.
- [x] Commit: `feat(ui): one showcase page for every viewer`.

### Task 4: Save queue and upload plan

**Files:** create `proof-builder/lib/proof-autosave.ts`, `proof-builder/lib/proof-canvas.ts`. Tests: `proof-builder/tests/proof-autosave.test.cjs`, `proof-canvas.test.cjs`.

**Produces:**
- `createSaveQueue<T>({ delay, save, onState }): { change(value: T): void; flush(): Promise<void>; dispose(): void }`, where `onState` receives `"pending" | "saving" | "saved" | "failed"`
- `type DraftBlock` (a `ShowBlock` plus upload state), `toSavedBlocks(blocks: DraftBlock[])`, `blocksForFiles(files: File[]): DraftBlock[]`, `blockForLink(url: string): DraftBlock | null`, `checkFiles(files, existing): string | null`, `moveBlock`, `splitGrid`

- [x] Write failing tests: changes within the delay make one save; a change during a save causes one more save with the newest value and never two at once; a failure reports `failed` and the next change retries; `toSavedBlocks` drops unfinished uploads and display fields, and turns a grid with one finished image into an image; 11 images make a grid of 10 and one image; limits return the right message.
- [x] Implement until `npm test` passes.
- [x] Commit: `feat(builder): save and upload queues for the canvas`.

### Task 5: Checklist and GitHub import

**Files:** modify `lib/proof-checklist.ts`, `lib/proof-readiness.ts`, `components/portal/github-missing-panel.tsx`, `github-import.tsx`, and their tests.

**Produces:** `CHECKLIST_PLACE: Record<ChecklistId, "canvas" | "publish">` in place of `CHECKLIST_STEP`.

- [x] Update the tests first: each item has a place; the new block types count as evidence when attaching a proof.
- [x] Implement, run `npm test`, and commit with Task 6, which uses it.

### Task 6: Canvas editor

**Files:** rewrite `components/portal/proof-editor.tsx`. Create `components/portal/proof-canvas/` with `canvas.tsx`, `block-frame.tsx`, `add-panel.tsx`, `publish-panel.tsx`, `preview.tsx`, `use-proof-draft.ts`. Delete `block-editor.tsx`, `proof-media-editor.tsx`, `proof-live-preview.tsx` and their styles.

**Consumes:** Tasks 2 to 5.

- [x] Build `use-proof-draft.ts`: form values, blocks, uploads, cover, undo, saving, publishing. Drafts use the save queue; published proofs save only from Update.
- [x] Build the canvas and Publish panel to match the mockup.
- [x] Run typecheck, lint, tests and build. Commit: `feat(builder): build a proof on a canvas`.

### Task 7: Browser tests and final checks

**Files:** modify `qa/tests/media.spec.mjs`, `github-import.spec.mjs`, and any other spec that uses the old editor or pages. Create `qa/tests/proof-canvas.spec.mjs`.

- [x] Cover: drop mixed files, retry a failure, reorder by keyboard, undo a removal, set the cover, publish, then the same order on the owner, Explore, public and company pages; an abandoned upload on a live proof changes nothing publicly; no draft is created by opening the page.
- [x] Check 1440, 900 and 390px, keyboard-only use, and axe.
- [ ] Run `npx astryx doctor --built <dir>` per app (done), then push and open a PR so CI runs the whole suite.
