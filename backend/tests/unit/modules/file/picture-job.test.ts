import { beforeEach, describe, expect, it, vi } from 'vitest';
const repo = vi.hoisted(() => ({ nextWithoutPages: vi.fn(), nextWithoutCard: vi.fn(), countAttempt: vi.fn(), finishPages: vi.fn(), finishCard: vi.fn(), failPicture: vi.fn(), failSpentPictures: vi.fn() }));
vi.mock('@/modules/file/file.repository.js', () => repo);
import { ConverterUnavailableError, UnreadableFileError } from '@/modules/file/converter.client.js';
import { createPictureJob } from '@/modules/file/picture-job.js';

const document = (id: string, previewAttempts = 0) => ({ id, key: `proofs/p/evidence/${id}.pptx`, mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', previewAttempts });
const page = (text: string) => ({ width: 1800, height: 1013, body: Buffer.from(text) });
const storage = { read: vi.fn(async () => Buffer.from('file')), write: vi.fn(async () => {}), delete: vi.fn(async () => {}) };
const converter = { convert: vi.fn(), card: vi.fn() };
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const pictures = createPictureJob({ storage, converter, logger });
/** Documents that wait. Like the database, it leaves out the ones already tried in this run. */
const waiting = (...documents: ReturnType<typeof document>[]) => repo.nextWithoutPages.mockImplementation(async (_types: string[], skip: string[]) => documents.find(d => !skip.includes(d.id)) ?? null);

beforeEach(() => { vi.clearAllMocks(); repo.nextWithoutCard.mockResolvedValue(null); repo.finishPages.mockResolvedValue(true); repo.finishCard.mockResolvedValue(true); converter.card.mockResolvedValue(Buffer.from('small')); converter.convert.mockResolvedValue({ pageCount: 40, pages: [page('one'), page('two')] }); });

describe('making page pictures of documents', () => {
  it('stores the pages beside the file and saves their shapes and the full page count', async () => {
    waiting(document('deck')); await pictures.run();
    expect(converter.convert).toHaveBeenCalledWith('pptx', Buffer.from('file'));
    expect(storage.write.mock.calls).toEqual([['proofs/p/evidence/deck.pptx.pages/1.jpg', Buffer.from('one'), 'image/jpeg'], ['proofs/p/evidence/deck.pptx.pages/2.jpg', Buffer.from('two'), 'image/jpeg']]);
    expect(repo.finishPages).toHaveBeenCalledWith('deck', { pageCount: 40, pages: [{ width: 1800, height: 1013 }, { width: 1800, height: 1013 }] });
  });
  it('gives up on an unreadable file at once and goes on with the next', async () => {
    waiting(document('bad'), document('good')); converter.convert.mockRejectedValueOnce(new UnreadableFileError('no'));
    await pictures.run();
    expect(repo.failPicture.mock.calls).toEqual([['pages', 'bad']]); expect(repo.finishPages.mock.calls[0]![0]).toBe('good');
  });
  it('tries another failure again in a later run, three times at most', async () => {
    converter.convert.mockRejectedValue(new Error('too slow'));
    waiting(document('slow', 0)); await pictures.run();
    expect(converter.convert).toHaveBeenCalledTimes(1); expect(repo.failPicture).not.toHaveBeenCalled();
    waiting(document('slow', 2)); await pictures.run();
    expect(repo.failPicture).toHaveBeenCalledWith('pages', 'slow');
  });
  it('waits without counting a try when the converter is not there', async () => {
    waiting(document('a'), document('b')); converter.convert.mockRejectedValue(new ConverterUnavailableError('off'));
    await pictures.run();
    expect(converter.convert).toHaveBeenCalledTimes(1); expect(repo.countAttempt.mock.calls).toEqual([['pages', 'a', 1], ['pages', 'a', -1]]); expect(repo.failPicture).not.toHaveBeenCalled();
  });
  it('removes the pages of a file deleted in the meantime', async () => {
    waiting(document('gone')); repo.finishPages.mockResolvedValue(false); await pictures.run();
    expect(storage.delete.mock.calls).toEqual([['proofs/p/evidence/gone.pptx.pages/1.jpg'], ['proofs/p/evidence/gone.pptx.pages/2.jpg']]);
  });
  it('makes one at a time, and still picks up a file that arrives during the work', async () => {
    const documents = [document('first')]; waiting(...documents);
    repo.nextWithoutPages.mockImplementation(async (_types: string[], skip: string[]) => documents.find(d => !skip.includes(d.id)) ?? null);
    let active = 0, most = 0;
    converter.convert.mockImplementation(async () => { most = Math.max(most, ++active); if (documents.length === 1) { documents.push(document('second')); void pictures.run(); } await new Promise(done => setTimeout(done, 5)); active--; return { pageCount: 1, pages: [page('x')] }; });
    await pictures.run();
    expect(most).toBe(1); expect(repo.finishPages.mock.calls.map(call => call[0])).toEqual(['first', 'second']);
  });
});

describe('making card pictures', () => {
  const file = (id: string, mimeType: string, cardAttempts = 0) => ({ id, key: `proofs/p/evidence/${id}`, mimeType, cardAttempts, previewAttempts: 0 });
  const waitingCards = (...files: ReturnType<typeof file>[]) => repo.nextWithoutCard.mockImplementation(async (_types: string[], skip: string[]) => files.find(f => !skip.includes(f.id)) ?? null);

  it('sends the image or video itself, and the first page of a document', async () => {
    repo.nextWithoutPages.mockResolvedValue(null);
    waitingCards(file('a.png', 'image/png'), file('b.mov', 'video/quicktime'), file('c.pdf', 'application/pdf')); await pictures.run();
    expect(storage.read.mock.calls).toEqual([['proofs/p/evidence/a.png'], ['proofs/p/evidence/b.mov'], ['proofs/p/evidence/c.pdf.pages/1.jpg']]);
    expect(converter.card.mock.calls.map(call => call[0])).toEqual(['png', 'mov', 'jpg']);
    expect(storage.write.mock.calls[0]).toEqual(['proofs/p/evidence/a.png.card.webp', Buffer.from('small'), 'image/webp']);
    expect(repo.finishCard.mock.calls).toEqual([['a.png'], ['b.mov'], ['c.pdf']]);
  });
  it('comes before the pages of documents, and a failure leaves those alone', async () => {
    waiting(document('deck')); waitingCards(file('bad.png', 'image/png'));
    converter.card.mockImplementation(async () => { expect(converter.convert).not.toHaveBeenCalled(); throw new UnreadableFileError('no'); });
    await pictures.run();
    expect(repo.failPicture.mock.calls).toEqual([['card', 'bad.png']]); expect(repo.finishPages.mock.calls[0]![0]).toBe('deck');
  });
  it('removes the picture of a file deleted in the meantime', async () => {
    repo.nextWithoutPages.mockResolvedValue(null); waitingCards(file('gone.png', 'image/png')); repo.finishCard.mockResolvedValue(false); await pictures.run();
    expect(storage.delete.mock.calls).toEqual([['proofs/p/evidence/gone.png.card.webp']]);
  });
});
