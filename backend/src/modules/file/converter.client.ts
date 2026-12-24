import { imageSize } from 'image-size';
import { MAX_PREVIEW_PAGES, type PageShape } from '@/lib/document-pages.js';

/** The document is damaged, locked or empty. Trying again will not help. */
export class UnreadableDocumentError extends Error {}
/** The converter is off, starting or busy, so this says nothing about the document. */
export class ConverterUnavailableError extends Error {}

export interface ConvertedDocument { pageCount: number; pages: (PageShape & { body: Buffer })[] }
export interface Converter { convert(type: string, body: Buffer): Promise<ConvertedDocument> }

// Longer than the converter's own limit of two minutes, so its answer arrives first.
const TIMEOUT_MS = 150_000;
const MAX_RESPONSE_BYTES = 80 * 1024 * 1024;

export function createConverter(baseUrl: string): Converter {
  return {
    async convert(type, body) {
      const healthy = await fetch(new URL('/health', baseUrl), { signal: AbortSignal.timeout(5_000) }).then(r => r.ok, () => false);
      if (!healthy) throw new ConverterUnavailableError('The converter does not answer');
      const response = await fetch(new URL(`/convert?type=${type}`, baseUrl), { method: 'POST', body: new Uint8Array(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (response.status === 422 || response.status === 413) throw new UnreadableDocumentError(`The converter answered ${response.status}`);
      if (response.status === 503) throw new ConverterUnavailableError('The converter is busy');
      if (!response.ok) throw new Error(`The converter answered ${response.status}`);
      // It opens files from strangers, so its answer is checked like any other input.
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.length;
        if (size > MAX_RESPONSE_BYTES) throw new Error('The converter sent too much');
        chunks.push(chunk);
      }
      const result = JSON.parse(Buffer.concat(chunks).toString()) as { pageCount?: unknown; pages?: unknown };
      if (!Number.isInteger(result.pageCount) || !Array.isArray(result.pages) || !result.pages.length) throw new Error('The converter sent no pages');
      const pages = result.pages.slice(0, MAX_PREVIEW_PAGES).map(value => {
        const page = Buffer.from(String(value), 'base64'), shape = imageSize(page);
        if (shape.type !== 'jpg' || !shape.width || !shape.height) throw new Error('The converter sent something that is not a page');
        return { width: shape.width, height: shape.height, body: page };
      });
      return { pageCount: result.pageCount as number, pages };
    },
  };
}
