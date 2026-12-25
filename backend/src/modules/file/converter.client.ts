import { imageSize } from 'image-size';
import { MAX_PREVIEW_PAGES, type PageShape } from '@/lib/document-pages.js';

/** The file is damaged, locked or empty. Trying again will not help. */
export class UnreadableFileError extends Error {}
/** The converter is off, starting or busy, so this says nothing about the file. */
export class ConverterUnavailableError extends Error {}

export interface ConvertedDocument { pageCount: number; pages: (PageShape & { body: Buffer })[] }
export interface Converter {
  /** Page pictures of a document. */
  convert(type: string, body: Buffer): Promise<ConvertedDocument>;
  /** One small WebP picture of an image or a video. */
  card(type: string, body: Buffer): Promise<Buffer>;
}

// Longer than the converter's own limit of two minutes, so its answer arrives first.
const TIMEOUT_MS = 150_000;
const MAX_PAGES_BYTES = 80 * 1024 * 1024;
const MAX_CARD_BYTES = 5 * 1024 * 1024;

export function createConverter(baseUrl: string): Converter {
  async function send(path: string, body: Buffer, maxBytes: number): Promise<Buffer> {
    const healthy = await fetch(new URL('/health', baseUrl), { signal: AbortSignal.timeout(5_000) }).then(r => r.ok, () => false);
    if (!healthy) throw new ConverterUnavailableError('The converter does not answer');
    const response = await fetch(new URL(path, baseUrl), { method: 'POST', body: new Uint8Array(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.status === 422 || response.status === 413) throw new UnreadableFileError(`The converter answered ${response.status}`);
    // 404: during a deploy the previous converter, which cannot do this yet, may still be running.
    if (response.status === 503 || response.status === 404) throw new ConverterUnavailableError(`The converter answered ${response.status}`);
    if (!response.ok) throw new Error(`The converter answered ${response.status}`);
    // It opens files from strangers, so its answer is checked like any other input.
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > maxBytes) throw new Error('The converter sent too much');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  return {
    async convert(type, body) {
      const result = JSON.parse((await send(`/convert?type=${type}`, body, MAX_PAGES_BYTES)).toString()) as { pageCount?: unknown; pages?: unknown };
      if (!Number.isInteger(result.pageCount) || !Array.isArray(result.pages) || !result.pages.length) throw new Error('The converter sent no pages');
      const pages = result.pages.slice(0, MAX_PREVIEW_PAGES).map(value => {
        const page = Buffer.from(String(value), 'base64'), shape = imageSize(page);
        if (shape.type !== 'jpg' || !shape.width || !shape.height) throw new Error('The converter sent something that is not a page');
        return { width: shape.width, height: shape.height, body: page };
      });
      return { pageCount: result.pageCount as number, pages };
    },
    async card(type, body) {
      const picture = await send(`/card?type=${type}`, body, MAX_CARD_BYTES), shape = imageSize(picture);
      if (shape.type !== 'webp' || !shape.width || !shape.height) throw new Error('The converter sent something that is not a card picture');
      return picture;
    },
  };
}
