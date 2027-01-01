import { inPageOrder, placedFiles } from '@/lib/content-blocks.js';
import type { MediaResolver } from '@/lib/media.js';
import { websiteCard } from '@/lib/website.js';

type SentFile = { objectId: string | null; mimeType: string | null };
const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const text = (value: unknown) => (typeof value === 'string' ? value : null);

/**
 * A link to the cover, or else the first picture, or else its first document, video or website, in the copy of a proof that was sent with an application. It comes
 * from that copy, not the live proof, which may have changed since. Same choice as withProofMedia.
 */
export async function snapshotThumbnail(snapshot: unknown, resolve: MediaResolver): Promise<string | null> {
  const sent = record(snapshot), cover = text(sent?.coverObjectId), coverUrl = cover ? await resolve(cover) : null;
  if (coverUrl) return await resolve.card?.(cover!) ?? coverUrl;
  const files = (Array.isArray(sent?.files) ? sent.files : []).flatMap((value): SentFile[] => {
    const file = record(value);
    return file ? [{ objectId: text(file.objectId), mimeType: text(file.mimeType) }] : [];
  });
  const shown = placedFiles(sent?.contentBlocks, files, cover);
  for (const file of shown) {
    if (!file.objectId || (file.mimeType && !file.mimeType.startsWith('image/'))) continue;
    const url = await resolve(file.objectId);
    // Older copies did not store the file type, so go by the name in the link.
    if (url && (file.mimeType || /\.(png|jpe?g|webp|gif|avif)(?:\?|$)/i.test(url))) return await resolve.card?.(file.objectId) ?? url;
  }
  for (const file of inPageOrder(sent?.contentBlocks, shown)) {
    const picture = file.objectId && await resolve.card?.(file.objectId);
    if (picture) return picture;
  }
  return websiteCard(sent?.contentBlocks, resolve.website);
}
