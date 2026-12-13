/**
 * Video helpers shared by the proof editor and every proof viewer. Copies live in proof-builder,
 * public and company (lib/video.ts), like components/media-gallery.tsx; keep them identical.
 */

/** Upload types the API accepts for proof evidence (backend STORAGE_LIMITS.PROOF_EVIDENCE). */
export const VIDEO_MIME_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
export const VIDEO_ACCEPT = ".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime";
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export type VideoLike = { objectId?: string | null; url?: string | null; mimeType?: string | null; presentation?: string | null };

/** An uploaded video file: its stored type says so, or (before that is known) its label or extension does. */
export function isVideo(file: VideoLike): boolean {
  if (file.mimeType) return file.mimeType.startsWith("video/");
  if (file.presentation === "VIDEO" && file.objectId) return true;
  return /\.(mp4|webm|mov)(?:\?|#|$)/i.test(file.url ?? "");
}

/**
 * The player address for a YouTube, Vimeo or Loom link, or null for anything else (which keeps
 * the plain "Open video" link). Only https links from those hosts are turned into players, and
 * the video id is checked against a strict pattern, so a pasted link can never choose the frame's
 * address.
 */
export function toEmbedUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let url: URL;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^(www\.|m\.)/, "");
  const path = url.pathname.split("/").filter(Boolean);
  const youTubeId = /^[A-Za-z0-9_-]{11}$/;
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const id = url.searchParams.get("v") ?? (["shorts", "embed", "live"].includes(path[0] ?? "") ? path[1] : undefined);
    return id && youTubeId.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === "youtu.be") {
    const id = path[0];
    return id && youTubeId.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = path.find(part => /^\d{6,12}$/.test(part));
    return id ? `https://player.vimeo.com/video/${id}` : null;
  }
  if (host === "loom.com") {
    const id = (path[0] === "share" || path[0] === "embed") ? path[1] : undefined;
    return id && /^[a-f0-9]{32}$/i.test(id) ? `https://www.loom.com/embed/${id}` : null;
  }
  return null;
}
