import type { StorageObject } from '@prisma/client';

/** What a page needs to show a linked website. Without pictures it shows the link. */
export interface WebsiteView {
  status: 'PENDING' | 'READY' | 'FAILED';
  title: string | null;
  canEmbed: boolean;
  /** The whole page, and the top of it for cards. */
  picture: { url: string; width: number; height: number } | null;
  cardUrl: string | null;
  checkedAt: string | null;
}
export type WebsiteLookup = (url: string) => Promise<WebsiteView | null>;

const MAX_URL = 2000; // Longer ones do not fit the index, and stay a plain link.

/** One spelling for each address, so "https://site.com" and "https://site.com/" share a picture. Null when it cannot have one. */
export function websiteUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && url.href.length <= MAX_URL ? url.href : null;
  } catch { return null; }
}

export const websiteKey = (id: string, kind: 'page' | 'card') => `websites/${id}.${kind}.jpg`;
/** A stored picture, in the form the file service signs. */
export const websitePicture = (id: string, kind: 'page' | 'card'): Pick<StorageObject, 'id' | 'key' | 'status'> => ({ id: `website/${id}/${kind}`, key: websiteKey(id, kind), status: 'READY' });

/** A card's last choice, for a proof without files to show: the top of its first website. */
export async function websiteCard(contentBlocks: unknown, lookup?: WebsiteLookup): Promise<string | null> {
  if (!lookup || !Array.isArray(contentBlocks)) return null;
  for (const block of contentBlocks as ({ type?: unknown; url?: unknown; display?: unknown } | null)[]) {
    if (block?.type !== 'link' || block.display === 'link' || typeof block.url !== 'string') continue;
    const card = (await lookup(block.url))?.cardUrl;
    if (card) return card;
  }
  return null;
}
