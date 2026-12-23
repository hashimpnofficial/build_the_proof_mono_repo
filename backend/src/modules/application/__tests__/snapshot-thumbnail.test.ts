import { describe, expect, it, vi } from 'vitest';
import { snapshotThumbnail } from '../snapshot-thumbnail.js';

const resolve = (extension = 'png') => vi.fn(async (id: string) => `https://files.example.com/${id}.${extension}?sig=1`);
const file = (objectId: string | null, mimeType?: string | null) => ({ kind: 'FILE', objectId, mimeType });

describe('picture of a proof as it was sent', () => {
  it('links the first image and leaves other files alone', async () => {
    const link = resolve();
    expect(await snapshotThumbnail({ files: [file('report', 'application/pdf'), file('cover', 'image/png'), file('second', 'image/png')] }, link)).toContain('/cover.png');
    expect(link).toHaveBeenCalledTimes(1);
  });

  it('only shows files the builder placed on the page', async () => {
    const snapshot = { contentBlocks: [{ id: 'c-1', type: 'image', objectId: 'placed' }], files: [file('removed', 'image/png'), file('placed', 'image/png')] };
    expect(await snapshotThumbnail(snapshot, resolve())).toContain('/placed.png');
  });

  it('goes by the file name for older copies that did not store the type', async () => {
    expect(await snapshotThumbnail({ files: [file('old')] }, resolve('jpg'))).toContain('/old.jpg');
    expect(await snapshotThumbnail({ files: [file('old')] }, resolve('pdf'))).toBeNull();
  });

  it('has no picture when there is none, the file is gone, or the copy is not readable', async () => {
    expect(await snapshotThumbnail({ files: [file(null)] }, resolve())).toBeNull();
    expect(await snapshotThumbnail({ files: [file('gone', 'image/png')] }, async () => null)).toBeNull();
    for (const bad of [null, 'text', [], {}, { files: 'no' }, { files: [null, 3] }]) expect(await snapshotThumbnail(bad, resolve())).toBeNull();
  });
});
