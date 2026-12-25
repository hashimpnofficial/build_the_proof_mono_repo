import type { Prisma, StorageObject } from '@prisma/client';

/** Documents the converter can turn into page pictures, with the name it knows each type by. */
export const DOCUMENT_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};
export const MAX_PREVIEW_PAGES = 30;

export interface PageShape { width: number; height: number }
type Signable = Pick<StorageObject, 'id' | 'key' | 'status'>;
/** Every query that shows a proof has to load these columns; without them a finished document would look unfinished and cards would load the full files. */
export type Previewed = Signable & { mimeType?: string; previewStatus: StorageObject['previewStatus']; previewPages: Prisma.JsonValue; previewPageCount: number | null; cardStatus: StorageObject['cardStatus'] };

/** Pages are stored beside their document: `<key>.pages/1.jpg` and so on. */
export const pageKey = (key: string, page: number) => `${key}.pages/${page}.jpg`;

export function pageShapes(object: Previewed): PageShape[] {
  return object.previewStatus === 'READY' && Array.isArray(object.previewPages) ? (object.previewPages as unknown as PageShape[]) : [];
}

/** One page in the form the file service signs, so a page link follows the same rules and lifetime as its file. */
export function previewPage(object: Previewed, page: number): Signable | null {
  return page <= pageShapes(object).length ? { id: `${object.id}/${page}`, key: pageKey(object.key, page), status: object.status } : null;
}
