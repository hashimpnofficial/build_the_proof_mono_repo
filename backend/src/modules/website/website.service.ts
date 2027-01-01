import cron from 'node-cron';
import type { Logger } from 'pino';
import type { StorageObject, WebsitePreview } from '@prisma/client';
import { captureJobError } from '@/lib/sentry.js';
import type { StorageService } from '@/lib/storage/storage.service.js';
import { websiteKey, websitePicture, websiteUrl, type WebsiteLookup, type WebsiteView } from '@/lib/website.js';
import { ConverterUnavailableError, UnreadableFileError } from '@/modules/file/converter.client.js';
import type { Camera } from './camera.client.js';
import * as repo from './website.repository.js';

export const MAX_WEBSITE_ATTEMPTS = 3;
const REFRESH_AFTER_MS = 60_000;

export interface WebsiteServiceDeps {
  storage: Pick<StorageService, 'write'>;
  camera: Camera;
  sign: (picture: Pick<StorageObject, 'id' | 'key' | 'status'>) => Promise<string | null>;
  /** Host names of our own sites, or ".domain" for all of its hosts. Inside a proof they could act for the person who is signed in. */
  ownHosts: string[];
  logger: Pick<Logger, 'info' | 'warn' | 'error'>;
}

/**
 * Pictures of the websites that proofs link to. Showing a proof asks for its websites; one that was never seen before is
 * added and its picture is taken in the background. So old proofs, and copies sent to companies, need nothing special.
 */
export function createWebsiteService({ storage, camera, sign, ownHosts, logger }: WebsiteServiceDeps) {
  const isOurs = (url: string) => { const { hostname } = new URL(url); return ownHosts.some(own => hostname === own.replace(/^\./, '') || (own.startsWith('.') && hostname.endsWith(own))); };

  async function view(row: WebsitePreview): Promise<WebsiteView> {
    const [url, cardUrl] = row.checkedAt ? await Promise.all([sign(websitePicture(row.id, 'page')), sign(websitePicture(row.id, 'card'))]) : [null, null];
    return {
      status: row.checkedAt ? 'READY' : row.status ?? 'PENDING', title: row.title, canEmbed: row.canEmbed && !isOurs(row.url),
      picture: url && row.width && row.height ? { url, width: row.width, height: row.height } : null, cardUrl, checkedAt: row.checkedAt?.toISOString() ?? null,
    };
  }

  /** The rows for these addresses. New ones are added and start waiting for their picture. */
  async function rowsFor(urls: string[]): Promise<Map<string, WebsitePreview>> {
    const found = new Map((await repo.findByUrls(urls)).map(row => [row.url, row])), missing = urls.filter(url => !found.has(url));
    if (missing.length) {
      await repo.add(missing);
      for (const row of await repo.findByUrls(missing)) found.set(row.url, row);
      void run();
    }
    return found;
  }

  // Everything asked for in the same moment, such as the cards of one list, is one query.
  let batch: { urls: Set<string>; rows: Promise<Map<string, WebsitePreview>> } | null = null;
  const lookup: WebsiteLookup = async value => {
    const url = websiteUrl(value);
    if (!url) return null;
    if (!batch) {
      const urls = new Set<string>();
      batch = { urls, rows: new Promise<void>(done => setImmediate(done)).then(() => { batch = null; return rowsFor([...urls]); }) };
    }
    batch.urls.add(url);
    const { rows } = batch;
    try {
      const row = (await rows).get(url);
      return row ? await view(row) : null;
    } catch (err) {
      // A proof must open without its website, too.
      logger.error({ err }, 'website preview: lookup failed');
      return null;
    }
  };

  /** For the editor: how far a website is, or a new picture of it. */
  async function request(url: string, isRefresh: boolean): Promise<WebsiteView & { isWaiting: boolean }> {
    if (isRefresh && await repo.refresh(url, new Date(Date.now() - REFRESH_AFTER_MS))) void run();
    const row = (await rowsFor([url])).get(url)!;
    return { ...await view(row), isWaiting: row.status === null };
  }

  /** False when the camera is not there, so the rest should wait too. */
  async function take(row: WebsitePreview): Promise<boolean> {
    // Counted before the work: a site that takes the whole API down is not tried forever.
    await repo.countAttempt(row.id, 1);
    try {
      const { url, title, allowsFraming, width, height, page, card } = await camera(row.url);
      await storage.write(websiteKey(row.id, 'page'), page, 'image/jpeg');
      await storage.write(websiteKey(row.id, 'card'), card, 'image/jpeg');
      // A redirect to http or to one of our own sites cannot be shown in a frame either.
      await repo.finish(row.id, { title, width, height, canEmbed: allowsFraming && url.startsWith('https:') && !isOurs(url) });
      logger.info({ websiteId: row.id }, 'website preview: made');
    } catch (err) {
      if (err instanceof ConverterUnavailableError) {
        await repo.countAttempt(row.id, -1);
        logger.warn({ err }, 'website preview: camera not available');
        return false;
      }
      const isFinal = err instanceof UnreadableFileError || row.attempts + 1 >= MAX_WEBSITE_ATTEMPTS;
      if (isFinal) await repo.fail({ id: row.id });
      logger.warn({ err, websiteId: row.id, final: isFinal }, 'website preview: not made');
    }
    return true;
  }

  let running = false, again = false;
  /** Works through everything that waits, one at a time. Each website gets one try per run; the next run tries again. */
  async function run(): Promise<void> {
    if (running) { again = true; return; }
    running = true;
    try {
      await repo.fail({ status: null, attempts: { gte: MAX_WEBSITE_ATTEMPTS } });
      const tried: string[] = [];
      do {
        again = false;
        for (let row = await repo.next(tried); row; row = await repo.next(tried)) {
          tried.push(row.id);
          if (!(await take(row))) return;
        }
      } while (again);
    } catch (err) {
      logger.error({ err }, 'website preview job failed');
      captureJobError('website-preview', err);
    } finally {
      running = false;
    }
  }

  /** Every minute, for anything a restart interrupted. Returns how to stop. */
  function start(): () => void {
    const task = cron.schedule('* * * * *', () => { void run(); });
    void run();
    return () => task.stop();
  }

  return { lookup, request, run, start };
}
export type WebsiteService = ReturnType<typeof createWebsiteService>;
