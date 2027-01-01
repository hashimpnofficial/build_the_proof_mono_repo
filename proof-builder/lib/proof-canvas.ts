/**
 * What the canvas editor does to a proof's blocks, kept apart from the screen so it can be tested:
 * turning dropped files and pasted links into blocks, tracking uploads, and deciding what is saved.
 */
import { CANVAS_ID_PREFIX, hasGap, type GridItem, type ShowBlock, type Website } from "./proof-blocks";
import { toEmbedUrl } from "./video";

const MB = 1024 * 1024;
/** The server enforces the same limits (backend proof.service.ts and STORAGE_LIMITS.PROOF_EVIDENCE). */
export const MAX_FILES = 20;
export const MAX_FILE_BYTES = 25 * MB;
export const MAX_PROOF_BYTES = 100 * MB;
export const MAX_GRID = 10;
export const FILE_ACCEPT = ".png,.jpg,.jpeg,.webp,.mp4,.m4v,.webm,.mov,.pdf,.docx,.pptx,.xlsx,.zip";
export const IMAGE_ACCEPT = ".png,.jpg,.jpeg,.webp";

/** The server's answer while editing. `isWaiting` is also true while an older picture is being replaced. */
export type WebsiteAnswer = Website & { isWaiting?: boolean };
/** A file on its way up. A failed one keeps its file, so it can be tried again. */
export type Upload = { file: File; status: "waiting" | "uploading" | "failed"; error?: string };
export type DraftItem = GridItem & { key: string; upload?: Upload };
export type DraftBlock = (Exclude<ShowBlock, { type: "grid" }> & { upload?: Upload }) | { id: string; type: "grid"; items: DraftItem[]; gap?: boolean };
export type SavedBlock = { id: string; type: ShowBlock["type"] } & Record<string, unknown>;

export const newId = () => CANVAS_ID_PREFIX + crypto.randomUUID();

const kindOf = (file: File): "image" | "video" | "file" | null => {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!FILE_ACCEPT.split(",").includes("." + extension)) return null;
  return IMAGE_ACCEPT.includes("." + extension) ? "image" : ["mp4", "m4v", "webm", "mov"].includes(extension) ? "video" : "file";
};

/** The blocks the editor opens with. Older ones get new ids: once saved, the canvas owns the whole page. */
export function draftFrom(blocks: ShowBlock[]): DraftBlock[] {
  return blocks.map(block => {
    const id = block.id.startsWith(CANVAS_ID_PREFIX) ? block.id : newId();
    return block.type === "grid" ? { ...block, id, items: block.items.map(item => ({ ...item, key: newId() })) } : { ...block, id };
  });
}

/** Why these files cannot be added, or null when they can. */
export function checkFiles(files: File[], existing: { count: number; bytes: number }): string | null {
  for (const file of files) {
    const kind = kindOf(file);
    if (!kind) return `${file.name} is not a type we can take. Use images (PNG, JPG, WebP), videos (MP4, WebM, MOV), PDF, Word, PowerPoint, Excel or ZIP.`;
    if (file.size === 0) return `${file.name} is empty. Check the file and try again.`;
    if (file.size > MAX_FILE_BYTES) return `${file.name} is over 25 MB.${kind === "video" ? " For a longer video, paste a YouTube, Vimeo or Loom link instead." : ""}`;
  }
  if (existing.count + files.length > MAX_FILES) return `A proof holds up to ${MAX_FILES} files. This one has ${existing.count}.`;
  if (existing.bytes + files.reduce((sum, file) => sum + file.size, 0) > MAX_PROOF_BYTES) return "A proof holds up to 100 MB in total. Remove something, or add a link instead.";
  return null;
}

/** Images dropped together sit together, in grids of up to 10. Everything else stands alone. */
export function blocksForFiles(files: File[], preview: (file: File) => string): DraftBlock[] {
  const media = (file: File) => ({ src: preview(file), name: file.name, mimeType: file.type || null, sizeBytes: file.size, upload: { file, status: "waiting" as const } });
  const images = files.filter(file => kindOf(file) === "image"), blocks: DraftBlock[] = [];
  for (let start = 0; start < images.length; start += MAX_GRID) {
    const group = images.slice(start, start + MAX_GRID);
    blocks.push(group.length === 1 ? { id: newId(), type: "image", ...media(group[0]!) } : { id: newId(), type: "grid", items: group.map(file => ({ key: newId(), ...media(file) })) });
  }
  for (const file of files) {
    const kind = kindOf(file);
    if (kind === "video" || kind === "file") blocks.push({ id: newId(), type: kind, ...media(file) });
  }
  return blocks;
}

/** A pasted address: a player when the video can play in the page, otherwise a website or link. "yourname.com" is enough. Null unless it is https. */
export function blockForLink(raw: string): DraftBlock | null {
  const typed = raw.trim(), url = /^[^\s/:@]+\.[^\s/:@]{2,}(?:[/?#]|$)/.test(typed) ? `https://${typed}` : typed;
  try { if (new URL(url).protocol !== "https:") return null; } catch { return null; }
  return toEmbedUrl(url) ? { id: newId(), type: "video", url } : { id: newId(), type: "link", url };
}

type MediaPatch = Pick<GridItem, "objectId" | "src" | "ratio" | "preview"> & { upload?: Upload };

/** Updates one upload, wherever it sits. A single block's key is its id. */
export function patchUpload(blocks: DraftBlock[], key: string, patch: MediaPatch): DraftBlock[] {
  return blocks.map(block => {
    if (block.type === "grid") return block.items.some(item => item.key === key) ? { ...block, items: block.items.map(item => (item.key === key ? { ...item, ...patch } : item)) } : block;
    return block.id === key ? ({ ...block, ...patch } as DraftBlock) : block;
  });
}

/** Documents the server turns into pages (backend lib/document-pages.ts). A ZIP stays a file. */
export const isDocument = (name: string) => /\.(pdf|docx|pptx|xlsx)$/i.test(name);

/** Uploaded documents whose pages are still being made. */
export function pendingPreviews(blocks: DraftBlock[]): { key: string; objectId: string }[] {
  return blocks.flatMap(block => (block.type === "file" && block.objectId && block.preview?.status === "PENDING" ? [{ key: block.id, objectId: block.objectId }] : []));
}

/** Linked websites the server is still taking a picture of, or has not been asked about. Null means it takes none. */
export function pendingSites(blocks: DraftBlock[]): string[] {
  return [...new Set(blocks.flatMap(block => (block.type === "link" && (block.site === undefined || block.site?.status === "PENDING" || (block.site as WebsiteAnswer | null)?.isWaiting) ? [block.url] : [])))];
}
export function patchSite(blocks: DraftBlock[], url: string, site: WebsiteAnswer | null): DraftBlock[] {
  return blocks.map(block => (block.type === "link" && block.url === url ? { ...block, site } : block));
}

/** Every upload that has not finished, including failed ones. */
export function uploadsIn(blocks: DraftBlock[]): Upload[] {
  return blocks.flatMap(block => (block.type === "grid" ? block.items.map(item => item.upload) : [block.upload])).filter((upload): upload is Upload => Boolean(upload));
}

export function pendingUploads(blocks: DraftBlock[]): { key: string; file: File }[] {
  const all = blocks.flatMap(block => (block.type === "grid" ? block.items.map(item => ({ key: item.key, upload: item.upload })) : [{ key: block.id, upload: block.upload }]));
  return all.flatMap(({ key, upload }) => (upload?.status === "waiting" ? [{ key, file: upload.file }] : []));
}

export function moveBlock(blocks: DraftBlock[], from: number, to: number): DraftBlock[] {
  if (from === to || !blocks[from] || to < 0 || to >= blocks.length) return blocks;
  const next = [...blocks], [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return next;
}

export function splitGrid(blocks: DraftBlock[], id: string): DraftBlock[] {
  return blocks.flatMap(block => (block.type === "grid" && block.id === id ? block.items.map(({ key, ...item }): DraftBlock => ({ id: key, type: "image", ...item, ...(block.gap ? { gap: true } : {}) })) : [block]));
}

/** Puts space between everything in the proof, or takes it away. */
export function setGap(blocks: DraftBlock[], isOn: boolean): DraftBlock[] {
  return blocks.map(block => ({ ...block, gap: isOn || undefined }));
}

/** Blocks on their way into a proof, spaced like the ones already in it. */
export function withCurrentGap(added: DraftBlock[], existing: DraftBlock[]): DraftBlock[] {
  return existing.length ? setGap(added, hasGap(existing)) : added;
}

/** Uploaded images in the proof, in order: the ones a cover can be chosen from. */
export function placedImages(blocks: DraftBlock[]): GridItem[] {
  return blocks.flatMap((block): GridItem[] => (block.type === "grid" ? block.items : block.type === "image" ? [block] : [])).filter(item => item.objectId);
}

/** Every stored file the blocks use. */
export function placedObjectIds(blocks: DraftBlock[]): string[] {
  return blocks.flatMap(block => (block.type === "grid" ? block.items.map(item => item.objectId) : ["objectId" in block ? block.objectId : undefined])).filter((id): id is string => Boolean(id));
}

const optional = (key: string, value: string | undefined, max: number) => { const text = value?.trim().slice(0, max); return text ? { [key]: text } : {}; };

/** The blocks as the server stores them. Unfinished uploads and blank text are left out, not refused. */
export function toSavedBlocks(blocks: DraftBlock[]): SavedBlock[] {
  return blocks.flatMap((block): SavedBlock[] => {
    const { id, type } = block, gap = block.gap ? { gap: true } : {}, shape = (item: { ratio?: number }) => (item.ratio ? { ratio: item.ratio } : {});
    switch (block.type) {
      case "heading": return block.value.trim() ? [{ id, type, value: block.value.slice(0, 300), ...gap }] : [];
      case "text": return block.value.trim() || block.heading?.trim() ? [{ id, type, value: block.value.slice(0, 10000), ...optional("heading", block.heading, 300), ...gap }] : [];
      case "link": return [{ id, type, url: block.url, ...optional("title", block.title, 120), ...optional("note", block.note, 500), ...(block.display ? { display: block.display } : {}), ...gap }];
      case "grid": {
        const items = block.items.filter(item => item.objectId).map(item => ({ objectId: item.objectId, ...optional("caption", item.caption, 500), ...shape(item) }));
        return items.length > 1 ? [{ id, type, items, ...gap }] : items.length === 1 ? [{ id, type: "image", ...items[0], ...gap }] : [];
      }
      case "video": if (!block.objectId && block.url) return [{ id, type, url: block.url, ...optional("caption", block.caption, 500), ...gap }]; // falls through
      default: return block.objectId ? [{ id, type, objectId: block.objectId, ...optional("caption", block.caption, 500), ...(block.type === "file" ? {} : shape(block)), ...gap }] : [];
    }
  });
}
