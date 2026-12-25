/**
 * Which uploaded files a proof's content blocks use. The editor and the pages that show a proof
 * follow the same rule in the apps' lib/proof-blocks.ts; keep the prefix the same in both.
 */

import { pictureOf } from './card-picture.js';
import type { Previewed } from './document-pages.js';

/** Block ids the canvas editor creates. Once every block has it, the blocks are the whole page. */
export const CANVAS_ID_PREFIX = 'c-';

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/** Every stored file one block shows: a grid has several, text and links have none. */
export function blockObjectIds(value: unknown): string[] {
  const block = asRecord(value);
  if (!block) return [];
  const holders = block.type === 'grid' && Array.isArray(block.items) ? block.items.map(asRecord) : [block];
  return holders.flatMap(holder => (typeof holder?.objectId === 'string' ? [holder.objectId] : []));
}

/**
 * The files viewers may see. A proof saved by the canvas shows only what its blocks place, so an
 * upload the builder has not placed (or has removed) never reaches a live page. Older proofs list
 * files outside their blocks, so all of theirs are kept.
 */
export function placedFiles<T extends { objectId: string | null }>(contentBlocks: unknown, all: T[], coverObjectId?: string | null): T[] {
  const blocks = Array.isArray(contentBlocks) ? contentBlocks : [];
  // An uploaded cover belongs on cards. It is on the page only when a block also places it.
  const files = coverObjectId && !blocks.flatMap(blockObjectIds).includes(coverObjectId) ? all.filter(file => file.objectId !== coverObjectId) : all;
  if (blocks.length === 0) return files;
  const isCanvas = blocks.every(value => {
    const id = asRecord(value)?.id;
    return typeof id === 'string' && id.startsWith(CANVAS_ID_PREFIX);
  });
  if (!isCanvas) return files;
  const placed = new Set(blocks.flatMap(blockObjectIds));
  return files.filter(file => file.objectId !== null && placed.has(file.objectId));
}

/** Files in the order the page shows them. Uploads finish in any order, so their own order says little; files outside the blocks come last. */
export function inPageOrder<T extends { objectId: string | null }>(contentBlocks: unknown, files: T[]): T[] {
  const ids = (Array.isArray(contentBlocks) ? contentBlocks : []).flatMap(blockObjectIds);
  const place = (file: T) => { const index = file.objectId ? ids.indexOf(file.objectId) : -1; return index < 0 ? ids.length : index; };
  return [...files].sort((a, b) => place(a) - place(b));
}

type Stored = { objectId: string | null; sortOrder: number; object: (Previewed & { mimeType: string }) | null };
/** The picture that stands for a proof on cards: its uploaded cover, or else the first image on its page, or else its first document or video. */
export function proofPicture(proof: { contentBlocks: unknown; coverObjectId: string | null; files: Stored[] }) {
  const isPicture = (file: Stored) => file.object?.status === 'READY' && file.object.mimeType.startsWith('image/');
  const shown = placedFiles(proof.contentBlocks, proof.files, proof.coverObjectId).sort((a, b) => a.sortOrder - b.sortOrder);
  const image = proof.files.find(file => file.objectId !== null && file.objectId === proof.coverObjectId && isPicture(file)) ?? shown.find(isPicture);
  return [...(image ? [image] : []), ...inPageOrder(proof.contentBlocks, shown)].map(file => file.object && pictureOf(file.object)).find(Boolean) ?? null;
}
