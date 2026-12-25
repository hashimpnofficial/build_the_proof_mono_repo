import type { StorageObject } from '@prisma/client';
import { previewPage, type Previewed } from './document-pages.js';

/** Images and videos the converter can make a card picture from, with the name it knows each type by. Documents use their first page. */
export const CARD_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

type Signable = Pick<StorageObject, 'id' | 'key' | 'status'>;

/** The card picture is stored beside its file. */
export const cardKey = (key: string) => `${key}.card.webp`;

/** The small picture, once it is made, in the form the file service signs. */
export function cardPicture(object: Previewed): Signable | null {
  return object.cardStatus === 'READY' ? { id: `${object.id}/card`, key: cardKey(object.key), status: object.status } : null;
}

/** What a card shows for a file: the small picture, or until then the image itself or the first page. Null when there is nothing to show. */
export function pictureOf(object: Previewed): Signable | null {
  if (object.status !== 'READY') return null;
  return cardPicture(object) ?? (object.mimeType?.startsWith('image/') ? object : previewPage(object, 1));
}
