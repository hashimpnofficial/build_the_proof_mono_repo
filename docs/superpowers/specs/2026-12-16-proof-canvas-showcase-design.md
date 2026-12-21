# Proof canvas and showcase

Approved 2026-12-16 (plan and clickable mockup: https://claude.ai/artifact/771XJ21HiTYStpJT2mzacF).

## What and why

Builders had to fill in a form before adding any work, and the work was split across Files, Links and Content blocks. Four pages then showed the result in four ways: Explore never showed headings, text or linked videos from content blocks, and the company page moved images out of the builder's order.

Now a builder places the work on one page, and everyone sees that same page.

**Not included:** comments, likes, co-owners, scheduling, custom colours or fonts, 3D, free-form layouts, higher limits. Limits stay at 20 files, 25MB each, 100MB per proof.

**It fails if** an old proof loses or repeats something, a live proof changes before the builder presses Update, or typed work is lost.

## Approaches considered

1. **Extend the ordered `contentBlocks` JSON (chosen).** No migration, and old proofs keep working.
2. New tables for page sections. Better for analytics, but needs a migration and a new snapshot format.
3. An off-the-shelf rich text editor. Good for writing, weak for grids and files, and a large dependency.

## Blocks

| Type | Fields | Notes |
|---|---|---|
| `heading` | `value` | Kept for old proofs. The editor no longer adds it. |
| `text` | `value`, `heading?` (300) | `heading` is new. |
| `image` | `objectId`, `caption?` | Unchanged. |
| `video` | `url` or `objectId`, `caption?` | Unchanged. |
| `grid` | `items`: 2 to 10 of `{objectId, caption?}`, `gap?` | New. Images only. |
| `file` | `objectId`, `caption?` | New. Anything that is not an image or video. |
| `link` | `url` (https), `title?` (120), `note?` (500) | New. |

**Gap between items (added 2026-12-18).** Everything on the page touches by default: images in a grid, and one item under another. One switch on the canvas, "Gap between items", puts 12px between them for the whole proof. It is stored as `gap: true` on every block, so it needs no migration and travels into snapshots. Text keeps room of its own.

**Grids never crop (added 2026-12-18).** As on Behance, each image keeps its shape and the images in a row share one height. Rows are chosen from the images' shapes, in order, with fewer per row on a phone. The shape is saved as `ratio` (width divided by height) at upload, on grid items and image blocks; older images are measured in the browser.

**Publishing (changed 2026-12-18).** A proof needs some work and one skill. Title, summary and category are optional; without a title it is published as "Untitled proof".

The server checks every file in a block, including each grid item: it must be READY, uploaded by this person, and belong to this proof.

## Old proofs, and the canvas mark

Old proofs keep files and links outside their blocks. `composeBlocks(proof)` returns the blocks followed by any file or link not already in one. The editor and every showcase page use it.

Once the canvas has saved a proof, its blocks are the whole page. A leftover file (an upload the builder has not placed yet, or one whose clean-up failed) must not appear. Canvas block ids start with `c-`; when every block has that prefix, `composeBlocks` adds nothing. The API applies the same rule (`placedFiles`), so an unplaced file is missing from public and company responses too, not only hidden on the page.

An older live proof has no mark yet. Before its first new upload, the editor saves the page exactly as it is, as canvas blocks, so the new file stays private until Update.

## Upload page

- Title and summary first, then one drop area, then blocks in reading order, with "Add here" between them.
- One dropped image makes an image block. Several make grids of up to 10. Videos and documents become their own blocks. A pasted link becomes a video player if it can play in the page, otherwise a link card.
- Each upload shows Uploading, then done, or failed with Try again. One failure never blocks the others.
- Blocks move by dragging the handle or with Move up and Move down. Removing a block offers Undo.
- A draft is created only once there is real content, then saves 2 seconds after the last change, one save at a time.
- **A published proof never saves by itself.** It has an Update button.
- The Publish panel holds cover, category, skills, tools, type, context and visibility. New proofs start Private.
- GitHub import moves to a button on the empty page. Links it finds become link blocks.
- Preview shows the real showcase component at desktop and phone width.

## Showcase page

**Behance layout (changed 2026-12-21).** Mockup: https://claude.ai/artifact/6SAwes7AvwSAJ9PSksuSGp. The page follows a Behance project page, measured on behance.net:
- A small header (40px avatar, title, owner), then the work in one white column up to 1232px, with square corners.
- A rail of round actions beside the work that stays in view: Follow (the owner's avatar), Message, the page's own actions (the main one in blue), Share, and More. On a narrow page the same buttons sit in a row under the header.
- Where the work ends: a black band with a big button for the main action, the title, views and saves, and the date and category; then a #191919 band with "More by" the owner.
- Below, bordered cards: About (the summary and the older story fields) on the left; Builder, project facts, Tools and Skills on the right, then Report.
- Follow is real: `builder_follows`, `PUT`/`DELETE /builders/:username/follow` (builders only, not yourself), `GET /me/following`, and a once-per-pair "followed you" notice. The public site sends Follow to the builder app (`?follow=1`) and Message to the company app. Since 2026-12-22 builders can message each other: the first message is a request the other builder accepts or deletes (a deleted request stops that builder), there is a separate "Allow messages from builders" switch, and the public site's Message asks whether you are a builder or a company.

Earlier version (2026-12-16):


- Work on the left; builder, actions, facts, skills and tools on the right, staying in view. On a phone, the builder and actions follow the summary, and the facts follow the work.
- Empty fields are hidden and nothing is invented. Old story fields appear after the blocks.
- Actions by page: the owner has Edit, Publish, Share, Archive and Delete; Explore has Save and View profile; public has Save, Share and Report; companies have Message, Save talent and Share. Company snapshots keep their notice.

## How it fits together

The apps have no shared package, so `components/proof-showcase.tsx` and `lib/proof-blocks.ts` are copied into `proof-builder`, `public` and `company`. `proof-builder/tests/showcase-copies.test.cjs` fails when the copies drift.

Release the backend before or with the three apps: the old backend rejects the new blocks. The deploy ships all four together.
