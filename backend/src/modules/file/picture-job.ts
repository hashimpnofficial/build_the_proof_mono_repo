import cron from 'node-cron';
import type { Logger } from 'pino';
import type { StorageObject } from '@prisma/client';
import { CARD_TYPES, cardKey } from '@/lib/card-picture.js';
import { DOCUMENT_TYPES, pageKey } from '@/lib/document-pages.js';
import { captureJobError } from '@/lib/sentry.js';
import type { StorageService } from '@/lib/storage/storage.service.js';
import { ConverterUnavailableError, UnreadableFileError, type Converter } from './converter.client.js';
import * as repo from './file.repository.js';

export const MAX_PICTURE_ATTEMPTS = 3;

export interface PictureJobDeps {
  storage: Pick<StorageService, 'read' | 'write' | 'delete'>;
  converter: Converter;
  logger: Pick<Logger, 'info' | 'warn' | 'error'>;
}

/**
 * Makes the pictures of files uploaded to proofs: the pages of a document, and one small picture for cards. One file at
 * a time, because the converter takes one. It works from the database, so files from before this feature are picked up,
 * and so is anything a restart interrupted.
 */
export function createPictureJob({ storage, converter, logger }: PictureJobDeps) {
  let running = false, again = false;

  /** Stores the pictures, then says so in the database. */
  async function store(pictures: { key: string; body: Buffer; type: string }[], finish: () => Promise<boolean>) {
    for (const { key, body, type } of pictures) await storage.write(key, body, type);
    // The file was deleted while its pictures were being made.
    if (!(await finish())) for (const { key } of pictures) await storage.delete(key);
  }

  const makers: Record<repo.PictureKind, (object: StorageObject) => Promise<void>> = {
    async pages({ id, key, mimeType }) {
      const { pageCount, pages } = await converter.convert(DOCUMENT_TYPES[mimeType]!, await storage.read(key));
      await store(
        pages.map(({ body }, index) => ({ key: pageKey(key, index + 1), body, type: 'image/jpeg' })),
        () => repo.finishPages(id, { pageCount, pages: pages.map(({ width, height }) => ({ width, height })) }),
      );
    },
    async card({ id, key, mimeType }) {
      const type = CARD_TYPES[mimeType];
      // A document is only handed over once it has pages.
      const body = await converter.card(type ?? 'jpg', await storage.read(type ? key : pageKey(key, 1)));
      await store([{ key: cardKey(key), body, type: 'image/webp' }], () => repo.finishCard(id));
    },
  };

  /** False when the converter is not there, so the rest should wait too. */
  async function make(kind: repo.PictureKind, object: StorageObject): Promise<boolean> {
    // Counted before the work: a file that takes the whole API down is not tried forever.
    const attempts = (kind === 'card' ? object.cardAttempts : object.previewAttempts) + 1;
    await repo.countAttempt(kind, object.id, 1);
    try {
      await makers[kind](object);
      logger.info({ objectId: object.id, kind }, 'proof picture: made');
    } catch (err) {
      if (err instanceof ConverterUnavailableError) {
        await repo.countAttempt(kind, object.id, -1);
        logger.warn({ err }, 'proof picture: converter not available');
        return false;
      }
      const final = err instanceof UnreadableFileError || attempts >= MAX_PICTURE_ATTEMPTS;
      if (final) await repo.failPicture(kind, object.id);
      logger.warn({ err, objectId: object.id, kind, final }, 'proof picture: not made');
      if (!(err instanceof UnreadableFileError)) captureJobError('proof-picture', err);
    }
    return true;
  }

  /** Works through everything that waits. Each file gets one try per run; the next run tries again. */
  async function run(): Promise<void> {
    if (running) { again = true; return; }
    running = true;
    try {
      await repo.failSpentPictures(MAX_PICTURE_ATTEMPTS);
      const tried: Record<repo.PictureKind, string[]> = { card: [], pages: [] };
      // Cards first: they take a moment, a long document can take minutes. A document's own card follows its pages.
      const next = async () => {
        const card = await repo.nextWithoutCard(Object.keys(CARD_TYPES), tried.card);
        if (card) return { kind: 'card' as const, object: card };
        const document = await repo.nextWithoutPages(Object.keys(DOCUMENT_TYPES), tried.pages);
        return document && { kind: 'pages' as const, object: document };
      };
      do {
        again = false;
        for (let waiting = await next(); waiting; waiting = await next()) {
          tried[waiting.kind].push(waiting.object.id);
          if (!(await make(waiting.kind, waiting.object))) return;
        }
      } while (again);
    } catch (err) {
      logger.error({ err }, 'proof picture job failed');
      captureJobError('proof-picture', err);
    } finally {
      running = false;
    }
  }

  /** Every minute, for anything an upload did not start itself. Returns how to stop. */
  function start(): () => void {
    const task = cron.schedule('* * * * *', () => { void run(); });
    void run();
    return () => task.stop();
  }

  return { run, start };
}
