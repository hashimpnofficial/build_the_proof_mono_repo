import { imageSize } from 'image-size';
import { z } from 'zod';
import { ConverterUnavailableError, UnreadableFileError } from '@/modules/file/converter.client.js';

export interface WebsitePictures { url: string; title: string | null; allowsFraming: boolean; width: number; height: number; page: Buffer; card: Buffer }
/** Throws UnreadableFileError when the site has no page to show, ConverterUnavailableError when the camera is off or busy. */
export type Camera = (url: string) => Promise<WebsitePictures>;

// Longer than the camera's own limit of one minute, so its answer arrives first.
const TIMEOUT_MS = 90_000;
const MAX_BYTES = 40 * 1024 * 1024;
const answer = z.object({ url: z.string().url(), title: z.string().max(200), allowsFraming: z.boolean(), page: z.string(), card: z.string() });

function jpeg(text: string) {
  const body = Buffer.from(text, 'base64'), { type, width, height } = imageSize(body);
  if (type !== 'jpg' || !width || !height) throw new Error('The camera sent something that is not a picture');
  return { body, width, height };
}

export function createCamera(baseUrl: string): Camera {
  return async url => {
    const healthy = await fetch(new URL('/health', baseUrl), { signal: AbortSignal.timeout(5_000) }).then(r => r.ok, () => false);
    if (!healthy) throw new ConverterUnavailableError('The camera does not answer');
    const response = await fetch(new URL('/picture', baseUrl), { method: 'POST', body: JSON.stringify({ url }), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.status === 503) throw new ConverterUnavailableError('The camera is busy');
    if (response.status === 422 || response.status === 400) throw new UnreadableFileError(`The camera answered ${response.status}`);
    if (!response.ok) throw new Error(`The camera answered ${response.status}`);
    // It runs pages from strangers, so its answer is checked like any other input.
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > MAX_BYTES) throw new Error('The camera sent too much');
      chunks.push(chunk);
    }
    const result = answer.parse(JSON.parse(Buffer.concat(chunks).toString())), page = jpeg(result.page);
    return { url: result.url, title: result.title || null, allowsFraming: result.allowsFraming, width: page.width, height: page.height, page: page.body, card: jpeg(result.card).body };
  };
}
