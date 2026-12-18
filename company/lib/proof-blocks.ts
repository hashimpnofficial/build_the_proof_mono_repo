/**
 * Turns any proof, old or new, into the one ordered list of blocks that the editor and every page
 * that shows a proof work from. Copies live in proof-builder, public and company; keep them
 * identical (proof-builder/tests/showcase-copies.test.cjs).
 */
import { isVideo, toEmbedUrl } from "./video";

/** Block ids the canvas editor creates. The server uses the same mark (backend lib/content-blocks.ts). */
export const CANVAS_ID_PREFIX = "c-";

export type ProofFileLike = {
  id?: string; kind?: string; objectId?: string | null; url?: string | null; label?: string | null;
  filename?: string | null; mimeType?: string | null; presentation?: string | null; description?: string | null; sizeBytes?: number | null;
};
/** What a page needs to show a stored file. `src` is a signed address, so it is never saved. */
export type Media = { objectId?: string; src?: string | null; name?: string; mimeType?: string | null; sizeBytes?: number | null };
export type GridItem = Media & { caption?: string };
export type ShowBlock =
  | { id: string; type: "heading"; value: string }
  | { id: string; type: "text"; value: string; heading?: string }
  | ({ id: string; type: "image"; caption?: string; gap?: boolean } & Media)
  | ({ id: string; type: "video"; url?: string; caption?: string } & Media)
  | { id: string; type: "grid"; items: GridItem[]; gap?: boolean }
  | ({ id: string; type: "file"; caption?: string } & Media)
  | { id: string; type: "link"; url: string; title?: string; note?: string };

const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value : undefined);
const isImageFile = (file: ProofFileLike) => (file.mimeType ? file.mimeType.startsWith("image/") : file.presentation === "IMAGE" || /\.(png|jpe?g|webp|gif|avif)(?:\?|$)/i.test(file.url ?? ""));

/** True once the canvas has saved this proof: its blocks are then the whole page. */
export function isCanvasLayout(blocks: { id?: unknown }[]): boolean {
  return blocks.length > 0 && blocks.every(block => typeof block?.id === "string" && block.id.startsWith(CANVAS_ID_PREFIX));
}

function media(objectId: string | undefined, url: unknown, files: Map<string, ProofFileLike>): Media {
  const file = objectId ? files.get(objectId) : undefined;
  return { objectId, src: file?.url ?? text(url) ?? null, name: text(file?.label) ?? text(file?.filename), mimeType: file?.mimeType ?? null, sizeBytes: file?.sizeBytes ?? null };
}

function readBlock(raw: unknown, files: Map<string, ProofFileLike>): ShowBlock | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const block = raw as Record<string, unknown>;
  const id = String(block.id ?? ""), value = typeof block.value === "string" ? block.value : "", caption = text(block.caption);
  const objectId = text(block.objectId), url = text(block.url), gap = block.gap === true ? { gap: true } : {};
  switch (block.type) {
    case "heading": return { id, type: "heading", value };
    case "text":
    case "paragraph": return { id, type: "text", value, heading: text(block.heading) };
    case "image": return objectId ? { id, type: "image", caption, ...gap, ...media(objectId, url, files) } : null;
    case "video": return objectId ? { id, type: "video", caption, ...media(objectId, url, files) } : url ? { id, type: "video", url, caption } : null;
    case "file": return objectId ? { id, type: "file", caption, ...media(objectId, url, files) } : null;
    case "link": return url ? { id, type: "link", url, title: text(block.title), note: text(block.note) } : null;
    case "grid": {
      const items = (Array.isArray(block.items) ? block.items : []).flatMap((item: Record<string, unknown> | null) => {
        const itemId = text(item?.objectId);
        return itemId ? [{ caption: text(item?.caption), ...media(itemId, item?.url, files) }] : [];
      });
      return items.length ? { id, type: "grid", items, ...gap } : null;
    }
    default: return null;
  }
}

/** A file or link that an older proof keeps outside its blocks, as the block it would be today. */
function blockFromFile(file: ProofFileLike, index: number): ShowBlock | null {
  const id = "file-" + (file.id ?? file.objectId ?? index);
  // Uploads are labelled with their file name, and bare links with their address; neither says anything new.
  const label = text(file.label), caption = label && label !== file.filename && label !== file.url ? label : undefined;
  if (!file.objectId) {
    const url = text(file.url);
    if (!url) return null;
    return toEmbedUrl(url) ? { id, type: "video", url, caption } : { id, type: "link", url, title: caption, note: text(file.description) };
  }
  const type = isImageFile(file) ? "image" : isVideo(file) ? "video" : "file";
  const about = [type === "file" ? undefined : caption, text(file.description)].filter(Boolean).join(" · ") || undefined;
  return { id, type, caption: about, ...media(file.objectId, file.url, new Map([[file.objectId, file]])) };
}

export function composeBlocks(proof: { contentBlocks?: unknown; files?: ProofFileLike[] | null }): ShowBlock[] {
  const raw = Array.isArray(proof.contentBlocks) ? proof.contentBlocks : [], files = proof.files ?? [];
  const byId = new Map(files.flatMap(file => (file.objectId ? [[file.objectId, file] as const] : [])));
  const blocks = raw.flatMap(item => readBlock(item, byId) ?? []);
  if (isCanvasLayout(raw)) return blocks;
  const shown = new Set(blocks.flatMap(block => (block.type === "grid" ? block.items.map(item => item.objectId) : ["objectId" in block ? block.objectId : undefined, "url" in block ? block.url : undefined])));
  const rest = files.filter(file => !shown.has(file.objectId ?? file.url ?? undefined));
  return [...blocks, ...rest.flatMap((file, index) => blockFromFile(file, index) ?? [])];
}

/** Whether a block shows something. Blank text does not count as work. */
export function hasWork(block: ShowBlock): boolean {
  switch (block.type) {
    case "heading": return Boolean(text(block.value));
    case "text": return Boolean(text(block.value) ?? text(block.heading));
    case "grid": return block.items.some(item => item.objectId);
    case "link": return Boolean(text(block.url));
    case "video": return Boolean(block.objectId ?? text(block.url));
    default: return Boolean(block.objectId);
  }
}

/**
 * Whether the builder asked for space between images; without that they touch. It is one choice for
 * the whole proof, kept on each image and grid block so that it travels with them into snapshots.
 */
export function hasGap(blocks: { type: string; gap?: boolean }[]): boolean {
  return blocks.some(block => (block.type === "image" || block.type === "grid") && block.gap === true);
}

/** How many of a grid's 6 columns an image takes: rows of three, then rows of two, so no row ends in a hole. */
export function gridSpan(index: number, count: number): 2 | 3 | 6 {
  if (count === 1) return 6;
  const rowsOfTwo = (3 - (count % 3)) % 3;
  return index < count - rowsOfTwo * 2 ? 2 : 3;
}

export function fileSize(bytes: number | null | undefined): string {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${Number(mb.toFixed(1))} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const TYPE_LABELS: Record<string, string> = {
  DOCUMENT: "Document", PRESENTATION: "Presentation (PPT)", IMAGE: "Image", VIDEO: "Video", AUDIO: "Audio",
  CODE_REPOSITORY: "Code / repository", WEBSITE: "Website / live demo", DATA_ANALYTICS: "Data / analytics", OTHER: "Other",
  // From the first editor. Older proofs carry these; they are no longer offered.
  PROJECT: "Project", CASE_STUDY: "Case study", DESIGN_SYSTEM: "Design system", CAMPAIGN: "Campaign", RESEARCH: "Research",
};

export function proofTypeLabel(value: string | null | undefined): string {
  return value ? TYPE_LABELS[value] ?? value : "";
}
