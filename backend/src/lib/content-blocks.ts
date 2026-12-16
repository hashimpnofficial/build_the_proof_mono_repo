/**
 * Which uploaded files a proof's content blocks use. The editor and the pages that show a proof
 * follow the same rule in the apps' lib/proof-blocks.ts; keep the prefix the same in both.
 */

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
export function placedFiles<T extends { objectId: string | null }>(contentBlocks: unknown, files: T[]): T[] {
  if (!Array.isArray(contentBlocks) || contentBlocks.length === 0) return files;
  const isCanvas = contentBlocks.every(value => {
    const id = asRecord(value)?.id;
    return typeof id === 'string' && id.startsWith(CANVAS_ID_PREFIX);
  });
  if (!isCanvas) return files;
  const placed = new Set(contentBlocks.flatMap(blockObjectIds));
  return files.filter(file => file.objectId !== null && placed.has(file.objectId));
}
