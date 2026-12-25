import { describe, expect, it, vi } from 'vitest';
import { proofPicture } from '@/lib/content-blocks.js';
import { withProofMedia, type MediaResolver } from '@/lib/media.js';
import { snapshotThumbnail } from '@/modules/application/snapshot-thumbnail.js';

const shape = { width: 1800, height: 1013 };
const deck = { id: 'deck', key: 'k/deck.pptx', status: 'READY' as const, mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', originalName: 'Deck.pptx', sizeBytes: 9, previewStatus: 'READY' as const, previewPages: [shape, shape], previewPageCount: 40, cardStatus: null };
const image = { id: 'image', key: 'k/image.png', status: 'READY' as const, mimeType: 'image/png', previewStatus: null, previewPages: null, previewPageCount: null, cardStatus: null };
const waiting = { ...deck, previewStatus: null, previewPages: null, previewPageCount: null }, failed = { ...waiting, previewStatus: 'FAILED' as const };
const zip = { ...waiting, id: 'zip', key: 'k/a.zip', mimeType: 'application/zip' };
const sign = async (object: { key: string; status: string } | null) => (object?.status === 'READY' ? `https://files.test/${object.key}` : null);
const resolver = (previews = true): MediaResolver => Object.assign(async (id: string) => `https://files.test/${id}`, { fromObject: sign, previews });
const file = (object: { id: string }, sortOrder = 0) => ({ kind: 'FILE', objectId: object.id, url: null, sortOrder });
const media = (objects: (typeof deck | typeof waiting | typeof failed | typeof zip | typeof image)[], options?: { pages?: boolean }, previews = true) =>
  withProofMedia({ files: objects.map(file) }, resolver(previews), objects.map(object => ({ objectId: object.id, object })), options);

describe('documents in a proof', () => {
  it('adds signed pages, their shapes and the full count when the proof itself is shown', async () => {
    const [shown] = (await media([deck], { pages: true })).files as unknown as { preview: unknown }[];
    expect(shown!.preview).toEqual({ status: 'READY', pageCount: 40, pages: [{ url: 'https://files.test/k/deck.pptx.pages/1.jpg', ...shape }, { url: 'https://files.test/k/deck.pptx.pages/2.jpg', ...shape }] });
  });
  it('says when pages are on their way, will not come, or do not apply', async () => {
    const preview = async (object: typeof waiting | typeof failed | typeof zip, on = true) => ((await media([object], { pages: true }, on)).files[0] as unknown as { preview: { status: string } | null }).preview?.status ?? null;
    expect(await preview(waiting)).toBe('PENDING'); expect(await preview(waiting, false)).toBe('FAILED');
    expect(await preview(failed)).toBe('FAILED'); expect(await preview(zip)).toBeNull();
  });
  it('gives lists only the first page, as the picture of a card without an image', async () => {
    const list = await media([deck]);
    expect(list.thumbnailUrl).toBe('https://files.test/k/deck.pptx.pages/1.jpg'); expect(list.files[0]).not.toHaveProperty('preview');
    expect((await media([deck, image])).thumbnailUrl).toBe('https://files.test/image'.replace('/image', '/k/image.png'));
    expect((await media([waiting])).thumbnailUrl).toBeNull();
  });
  it('uses the same picture for saved proofs and talent', () => {
    const pick = (...objects: (typeof deck | typeof image | typeof waiting)[]) => proofPicture({ contentBlocks: [], coverObjectId: null, files: objects.map((object, index) => ({ objectId: object.id, sortOrder: index, object })) });
    expect(pick(deck, image)?.key).toBe('k/image.png'); expect(pick(deck)?.key).toBe('k/deck.pptx.pages/1.jpg'); expect(pick(waiting)).toBeNull();
  });
  it('does not show the page of a document the builder has not placed', () => {
    expect(proofPicture({ contentBlocks: [{ id: 'c-1', type: 'text' }], coverObjectId: null, files: [{ objectId: 'deck', sortOrder: 0, object: deck }] })).toBeNull();
  });
  it('uses the first page for a proof that was sent with an application', async () => {
    const card = vi.fn(async (id: string) => `https://files.test/${id}/1.jpg`), resolve = Object.assign(async (id: string) => `https://files.test/${id}`, { card });
    const sent = (...files: { objectId: string; mimeType: string }[]) => snapshotThumbnail({ files }, resolve);
    expect(await sent({ objectId: 'deck', mimeType: deck.mimeType })).toBe('https://files.test/deck/1.jpg');
    expect(await sent({ objectId: 'deck', mimeType: deck.mimeType }, { objectId: 'image', mimeType: 'image/png' })).toBe('https://files.test/image/1.jpg');
  });
  it('shows the document that comes first on the page, not the one that finished uploading first', async () => {
    const report = { ...deck, id: 'report', key: 'k/report.pdf' }, uploaded = [report, deck];
    const contentBlocks = [{ id: 'c-1', type: 'file', objectId: 'deck' }, { id: 'c-2', type: 'file', objectId: 'report' }], page = 'k/deck.pptx.pages/1.jpg';
    expect(proofPicture({ contentBlocks, coverObjectId: null, files: uploaded.map((object, sortOrder) => ({ objectId: object.id, sortOrder, object })) })?.key).toBe(page);
    const list = await withProofMedia({ contentBlocks, files: uploaded.map(file) }, resolver(), uploaded.map(object => ({ objectId: object.id, object })));
    expect(list.thumbnailUrl).toBe('https://files.test/' + page);
    const resolve = Object.assign(async (id: string) => `https://files.test/${id}`, { card: async (id: string) => `https://files.test/${id}/1.jpg` });
    expect(await snapshotThumbnail({ contentBlocks, files: uploaded.map(object => ({ objectId: object.id, mimeType: object.mimeType })) }, resolve)).toBe('https://files.test/deck/1.jpg');
  });
});

describe('small card pictures', () => {
  const small = { cardStatus: 'READY' as const }, video = { ...image, id: 'video', key: 'k/film.mov', mimeType: 'video/quicktime' };
  type Any = Omit<typeof image, 'cardStatus'> & { cardStatus: 'READY' | 'FAILED' | null };
  const stored = (objects: Any[]) => objects.map((object, sortOrder) => ({ objectId: object.id, sortOrder, object }));
  /** The card picture in a list, which has to match the one for saved proofs and talent. */
  async function card(objects: Any[], coverObjectId: string | null = null, contentBlocks: unknown = []) {
    const { thumbnailUrl } = await withProofMedia({ files: objects.map(file), coverObjectId, contentBlocks }, resolver(), stored(objects));
    expect(proofPicture({ contentBlocks, coverObjectId, files: stored(objects) })?.key ?? null).toBe(thumbnailUrl?.replace('https://files.test/', '') ?? null);
    return thumbnailUrl?.replace('https://files.test/k/', '') ?? null;
  }
  it('replaces the full image once it is made, and the proof itself keeps the full one', async () => {
    expect(await card([image])).toBe('image.png'); expect(await card([{ ...image, cardStatus: 'FAILED' }])).toBe('image.png');
    expect(await card([{ ...image, ...small }])).toBe('image.png.card.webp');
    const shown = await withProofMedia({ files: [file(image)] }, resolver(), stored([{ ...image, ...small }]), { pages: true });
    expect(shown.files[0]!.url).toBe('https://files.test/k/image.png');
  });
  it('uses the small picture of the cover', async () => {
    const cover = { ...image, ...small, id: 'cover', key: 'k/cover.png' };
    expect(await card([{ ...image, ...small }, cover], 'cover', [{ id: 'c-1', type: 'image', objectId: 'image' }])).toBe('cover.png.card.webp');
  });
  it('shows a frame of a video when the proof has no image, and nothing until it is made', async () => {
    expect(await card([video])).toBeNull(); expect(await card([{ ...video, ...small }])).toBe('film.mov.card.webp');
    expect(await card([{ ...video, ...small }, { ...image, ...small }])).toBe('image.png.card.webp');
  });
  it('uses whichever of a document and a video comes first on the page', async () => {
    const objects = [{ ...deck, ...small }, { ...video, ...small }] as unknown as Any[], block = (id: string) => ({ id: 'c-' + id, type: 'file', objectId: id });
    expect(await card(objects, null, [block('video'), block('deck')])).toBe('film.mov.card.webp');
    expect(await card(objects, null, [block('deck'), block('video')])).toBe('deck.pptx.card.webp');
  });
});
