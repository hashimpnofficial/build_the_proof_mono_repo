/**
 * Turns any proof, old or new, into the one ordered list of blocks that the editor and every page
 * that shows a proof work from. Copies live in proof-builder, public and company; keep them
 * identical (proof-builder/tests/showcase-copies.test.cjs).
 */
import { isVideo, toEmbedUrl } from "./video";

/** Block ids the canvas editor creates. The server uses the same mark (backend lib/content-blocks.ts). */
export const CANVAS_ID_PREFIX = "c-";

/** A document as page pictures (backend lib/document-pages.ts). `pageCount` counts every page; only the first 30 have a picture. */
export type DocumentPreview = { status: "PENDING" | "READY" | "FAILED"; pageCount: number | null; pages: { url: string; width: number; height: number }[] };

export type ProofFileLike = {
  id?: string; kind?: string; objectId?: string | null; url?: string | null; label?: string | null;
  filename?: string | null; mimeType?: string | null; presentation?: string | null; description?: string | null; sizeBytes?: number | null; preview?: DocumentPreview | null;
};
/** A linked website (backend lib/website.ts). `picture` is the whole page; `canEmbed` says the site itself may run in a frame. */
export type Website = { status: "PENDING" | "READY" | "FAILED"; title: string | null; canEmbed: boolean; picture: { url: string; width: number; height: number } | null };
/** What a page needs to show a stored file. `src` is a signed address, so it is never saved. */
export type Media = { objectId?: string; src?: string | null; name?: string; mimeType?: string | null; sizeBytes?: number | null; preview?: DocumentPreview | null };
/** `ratio` is the width divided by the height, saved at upload so a page can hold the right space before the image or video loads. */
/** `page` is set when the image is one page of the document `objectId`. */
export type GridItem = Media & { caption?: string; ratio?: number; page?: number };
/** `gap` is one choice for the whole proof, kept on every block so that it travels with them into snapshots. */
export type ShowBlock = { gap?: boolean } & (
  | { id: string; type: "heading"; value: string }
  | { id: string; type: "text"; value: string; heading?: string }
  | ({ id: string; type: "image"; caption?: string; ratio?: number } & Media)
  | ({ id: string; type: "video"; url?: string; caption?: string; ratio?: number } & Media)
  | { id: string; type: "grid"; items: GridItem[] }
  | ({ id: string; type: "file"; caption?: string } & Media)
  /** `display` is the builder's choice to keep a plain link. `site` comes from the server and is never saved. */
  | { id: string; type: "link"; url: string; title?: string; note?: string; display?: "link"; site?: Website | null }
);

const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value : undefined);
const shape = (value: unknown) => (typeof value === "number" && value >= 0.01 && value <= 100 ? { ratio: value } : {});
const isImageFile = (file: ProofFileLike) => (file.mimeType ? file.mimeType.startsWith("image/") : file.presentation === "IMAGE" || /\.(png|jpe?g|webp|gif|avif)(?:\?|$)/i.test(file.url ?? ""));

/** True once the canvas has saved this proof: its blocks are then the whole page. */
export function isCanvasLayout(blocks: { id?: unknown }[]): boolean {
  return blocks.length > 0 && blocks.every(block => typeof block?.id === "string" && block.id.startsWith(CANVAS_ID_PREFIX));
}

function media(objectId: string | undefined, url: unknown, files: Map<string, ProofFileLike>): Media {
  const file = objectId ? files.get(objectId) : undefined;
  return { objectId, src: file?.url ?? text(url) ?? null, name: text(file?.label) ?? text(file?.filename), mimeType: file?.mimeType ?? null, sizeBytes: file?.sizeBytes ?? null, ...(file?.preview ? { preview: file.preview } : {}) };
}

function readBlock(raw: unknown, files: Map<string, ProofFileLike>): ShowBlock | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const block = raw as Record<string, unknown>;
  const id = String(block.id ?? ""), value = typeof block.value === "string" ? block.value : "", caption = text(block.caption);
  const objectId = text(block.objectId), url = text(block.url), gap = block.gap === true ? { gap: true } : {};
  switch (block.type) {
    case "heading": return { id, type: "heading", value, ...gap };
    case "text":
    case "paragraph": return { id, type: "text", value, heading: text(block.heading), ...gap };
    case "image": return objectId ? { id, type: "image", caption, ...shape(block.ratio), ...gap, ...media(objectId, url, files) } : null;
    case "video": return objectId ? { id, type: "video", caption, ...shape(block.ratio), ...gap, ...media(objectId, url, files) } : url ? { id, type: "video", url, caption, ...gap } : null;
    case "file": return objectId ? { id, type: "file", caption, ...gap, ...media(objectId, url, files) } : null;
    case "link": return url ? { id, type: "link", url, title: text(block.title), note: text(block.note), ...(block.display === "link" ? { display: "link" as const } : {}), ...(block.site && typeof block.site === "object" ? { site: block.site as Website } : {}), ...gap } : null;
    case "grid": {
      const items = (Array.isArray(block.items) ? block.items : []).flatMap((item: Record<string, unknown> | null) => {
        const itemId = text(item?.objectId);
        return itemId ? [{ caption: text(item?.caption), ...shape(item?.ratio), ...media(itemId, item?.url, files) }] : [];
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

const extensionOf = (name: string | undefined) => (name?.includes(".") ? name.split(".").pop()!.toUpperCase() : "");

/** The pages of a document as images, in order. Empty while they are being made, or when there are none. */
export function documentPages(file: Media): GridItem[] {
  const pages = file.preview?.pages ?? [], count = file.preview?.pageCount ?? pages.length;
  return pages.map(({ url, width, height }, index) => ({ objectId: file.objectId, page: index + 1, src: url, ratio: width / height, mimeType: "image/jpeg", caption: `${file.name ?? "Document"}, page ${index + 1} of ${count}` }));
}

/** The website to show for a link, or null when the page shows the link itself. */
export function shownSite(block: { display?: "link"; site?: Website | null }): Website | null {
  return block.display !== "link" && block.site && (block.site.canEmbed || block.site.picture) ? block.site : null;
}

/** What a document is, in a few words: "PPTX, 12 pages", or its size while the pages are not known. */
export function documentDetail(file: Media): string {
  const count = file.preview?.pageCount;
  return [extensionOf(file.name), count ? `${count} ${count === 1 ? "page" : "pages"}` : fileSize(file.sizeBytes)].filter(Boolean).join(", ");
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

/** Whether the builder asked for space between the items on the page. Without that they touch. */
export function hasGap(blocks: { gap?: boolean }[]): boolean {
  return blocks.some(block => block.gap === true);
}

/** The combined shape a row aims for, and how many images it takes before they get too small to read. */
const ROW = { wide: { shape: 2.4, max: 3 }, narrow: { shape: 1.6, max: 2 } };

/**
 * How many images go in each row of a grid. Images keep their shape and order: a row's images share
 * one height and fill the width, so this picks the rows whose heights come out closest to a good size.
 */
export function gridRows(ratios: number[], width: "wide" | "narrow"): number[] {
  const { shape, max } = ROW[width], best: { cost: number; rows: number[] }[] = [];
  best[ratios.length] = { cost: 0, rows: [] };
  for (let start = ratios.length - 1; start >= 0; start--) {
    let sum = 0;
    for (let end = start + 1; end <= ratios.length; end++) {
      sum += ratios[end - 1]!;
      // Narrow images, such as phone screenshots, may go past the usual number while they still fit.
      if (end - start > max && sum > shape) break;
      const rest = best[end]!, cost = rest.cost + Math.log(sum / shape) ** 2;
      // On a tie the fuller row goes first.
      if (!best[start] || cost <= best[start].cost + 1e-9) best[start] = { cost, rows: [end - start, ...rest.rows] };
    }
  }
  return best[0]!.rows;
}

/** Each image's share of its row, as a CSS width that leaves room for the gaps. The last 1% is given back by growing, so rounding never wraps a row. */
export function gridWidths(ratios: number[], width: "wide" | "narrow", gap: number): string[] {
  let start = 0;
  return gridRows(ratios, width).flatMap(size => {
    const row = ratios.slice(start, start += size), sum = row.reduce((total, ratio) => total + ratio, 0);
    return row.map(ratio => `calc((100% - ${(size - 1) * gap}px) * ${(ratio / sum * 0.99).toFixed(5)})`);
  });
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
