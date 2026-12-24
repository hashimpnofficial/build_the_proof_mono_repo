import { beforeEach, describe, expect, it, vi } from 'vitest';
const repo = vi.hoisted(() => ({ nextWithoutPreview: vi.fn(), startPreview: vi.fn(), releasePreview: vi.fn(), finishPreview: vi.fn(), failPreview: vi.fn(), failSpentPreviews: vi.fn() }));
vi.mock('@/modules/file/file.repository.js', () => repo);
import { ConverterUnavailableError, UnreadableDocumentError } from '@/modules/file/converter.client.js';
import { createDocumentPreviews } from '@/modules/file/document-preview.js';

const document = (id: string, previewAttempts = 0) => ({ id, key: `proofs/p/evidence/${id}.pptx`, mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', previewAttempts });
const page = (text: string) => ({ width: 1800, height: 1013, body: Buffer.from(text) });
const storage = { read: vi.fn(async () => Buffer.from('file')), write: vi.fn(async () => {}), delete: vi.fn(async () => {}) };
const converter = { convert: vi.fn() };
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const previews = createDocumentPreviews({ storage, converter, logger });
/** Documents that wait. Like the database, it leaves out the ones already tried in this run. */
const waiting = (...documents: ReturnType<typeof document>[]) => repo.nextWithoutPreview.mockImplementation(async (_types: string[], skip: string[]) => documents.find(d => !skip.includes(d.id)) ?? null);

beforeEach(() => { vi.clearAllMocks(); repo.finishPreview.mockResolvedValue(true); converter.convert.mockResolvedValue({ pageCount: 40, pages: [page('one'), page('two')] }); });

describe('making page pictures of documents', () => {
  it('stores the pages beside the file and saves their shapes and the full page count', async () => {
    waiting(document('deck')); await previews.run();
    expect(converter.convert).toHaveBeenCalledWith('pptx', Buffer.from('file'));
    expect(storage.write.mock.calls).toEqual([['proofs/p/evidence/deck.pptx.pages/1.jpg', Buffer.from('one'), 'image/jpeg'], ['proofs/p/evidence/deck.pptx.pages/2.jpg', Buffer.from('two'), 'image/jpeg']]);
    expect(repo.finishPreview).toHaveBeenCalledWith('deck', { pageCount: 40, pages: [{ width: 1800, height: 1013 }, { width: 1800, height: 1013 }] });
  });
  it('gives up on an unreadable file at once and goes on with the next', async () => {
    waiting(document('bad'), document('good')); converter.convert.mockRejectedValueOnce(new UnreadableDocumentError('no'));
    await previews.run();
    expect(repo.failPreview.mock.calls).toEqual([['bad']]); expect(repo.finishPreview.mock.calls[0]![0]).toBe('good');
  });
  it('tries another failure again in a later run, three times at most', async () => {
    converter.convert.mockRejectedValue(new Error('too slow'));
    waiting(document('slow', 0)); await previews.run();
    expect(converter.convert).toHaveBeenCalledTimes(1); expect(repo.failPreview).not.toHaveBeenCalled();
    waiting(document('slow', 2)); await previews.run();
    expect(repo.failPreview).toHaveBeenCalledWith('slow');
  });
  it('waits without counting a try when the converter is not there', async () => {
    waiting(document('a'), document('b')); converter.convert.mockRejectedValue(new ConverterUnavailableError('off'));
    await previews.run();
    expect(converter.convert).toHaveBeenCalledTimes(1); expect(repo.releasePreview).toHaveBeenCalledWith('a'); expect(repo.failPreview).not.toHaveBeenCalled();
  });
  it('removes the pages of a file deleted in the meantime', async () => {
    waiting(document('gone')); repo.finishPreview.mockResolvedValue(false); await previews.run();
    expect(storage.delete.mock.calls).toEqual([['proofs/p/evidence/gone.pptx.pages/1.jpg'], ['proofs/p/evidence/gone.pptx.pages/2.jpg']]);
  });
  it('makes one at a time, and still picks up a file that arrives during the work', async () => {
    const documents = [document('first')]; waiting(...documents);
    repo.nextWithoutPreview.mockImplementation(async (_types: string[], skip: string[]) => documents.find(d => !skip.includes(d.id)) ?? null);
    let active = 0, most = 0;
    converter.convert.mockImplementation(async () => { most = Math.max(most, ++active); if (documents.length === 1) { documents.push(document('second')); void previews.run(); } await new Promise(done => setTimeout(done, 5)); active--; return { pageCount: 1, pages: [page('x')] }; });
    await previews.run();
    expect(most).toBe(1); expect(repo.finishPreview.mock.calls.map(call => call[0])).toEqual(['first', 'second']);
  });
});
