import cron from 'node-cron';
import type { Logger } from 'pino';
import type { StorageObject } from '@prisma/client';
import { DOCUMENT_TYPES, pageKey } from '@/lib/document-pages.js';
import { captureJobError } from '@/lib/sentry.js';
import type { StorageService } from '@/lib/storage/storage.service.js';
import { ConverterUnavailableError, UnreadableDocumentError, type Converter } from './converter.client.js';
import * as repo from './file.repository.js';

export const MAX_PREVIEW_ATTEMPTS = 3;

export interface DocumentPreviewDeps {
  storage: Pick<StorageService, 'read' | 'write' | 'delete'>;
  converter: Converter;
  logger: Pick<Logger, 'info' | 'warn' | 'error'>;
}

/**
 * Turns documents uploaded to proofs into page pictures, one at a time. It works from the database, so documents
 * from before this feature are picked up, and so is anything a restart interrupted.
 */
export function createDocumentPreviews({ storage, converter, logger }: DocumentPreviewDeps) {
  let running = false, again = false;

  /** False when the converter is not there, so the rest should wait too. */
  async function make(object: StorageObject): Promise<boolean> {
    // Counted before the work: a document that takes the whole API down is not tried forever.
    await repo.startPreview(object.id);
    try {
      const { pageCount, pages } = await converter.convert(DOCUMENT_TYPES[object.mimeType]!, await storage.read(object.key));
      for (const [index, page] of pages.entries()) await storage.write(pageKey(object.key, index + 1), page.body, 'image/jpeg');
      const saved = await repo.finishPreview(object.id, { pageCount, pages: pages.map(({ width, height }) => ({ width, height })) });
      // The document was deleted while its pages were being made.
      if (!saved) for (const index of pages.keys()) await storage.delete(pageKey(object.key, index + 1));
      logger.info({ objectId: object.id, pageCount }, 'document preview: made');
    } catch (err) {
      if (err instanceof ConverterUnavailableError) {
        await repo.releasePreview(object.id);
        logger.warn({ err }, 'document preview: converter not available');
        return false;
      }
      const final = err instanceof UnreadableDocumentError || object.previewAttempts + 1 >= MAX_PREVIEW_ATTEMPTS;
      if (final) await repo.failPreview(object.id);
      logger.warn({ err, objectId: object.id, final }, 'document preview: not made');
      if (!(err instanceof UnreadableDocumentError)) captureJobError('document-preview', err);
    }
    return true;
  }

  /** Works through everything that waits. Each document gets one try per run; the next run tries again. */
  async function run(): Promise<void> {
    if (running) { again = true; return; }
    running = true;
    try {
      await repo.failSpentPreviews(MAX_PREVIEW_ATTEMPTS);
      const tried: string[] = [];
      do {
        again = false;
        for (let next = await repo.nextWithoutPreview(Object.keys(DOCUMENT_TYPES), tried); next; next = await repo.nextWithoutPreview(Object.keys(DOCUMENT_TYPES), tried)) {
          tried.push(next.id);
          if (!(await make(next))) return;
        }
      } while (again);
    } catch (err) {
      logger.error({ err }, 'document preview job failed');
      captureJobError('document-preview', err);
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
