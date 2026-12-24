import { promises as fs } from 'node:fs';
import path from 'node:path';
import { signLocalUrl } from '@/lib/storage/local-signature.js';
import type {
  CreatePresignedUploadParams,
  ObjectHead,
  PresignedUpload,
  StorageService,
} from '@/lib/storage/storage.service.js';

export interface LocalDriverConfig {
  rootDir: string;
  baseUrl: string;
  secret: string;
}

const DEFAULT_UPLOAD_TTL_SECONDS = 15 * 60;

function filePathFor(rootDir: string, key: string): string {
  return path.join(rootDir, key);
}

function metaPathFor(rootDir: string, key: string): string {
  return `${filePathFor(rootDir, key)}.meta.json`;
}

function buildSignedUrl(baseUrl: string, method: string, key: string, exp: number, secret: string): string {
  const sig = signLocalUrl(method, key, exp, secret);
  return `${baseUrl}/__local-storage/${key}?exp=${exp}&sig=${sig}`;
}

export function createLocalDriver(config: LocalDriverConfig): StorageService {
  return {
    async createPresignedUpload(params: CreatePresignedUploadParams): Promise<PresignedUpload> {
      const expiresInSeconds = params.expiresInSeconds ?? DEFAULT_UPLOAD_TTL_SECONDS;
      const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
      return {
        objectId: params.objectId,
        key: params.key,
        uploadUrl: buildSignedUrl(config.baseUrl, 'PUT', params.key, exp, config.secret),
        expiresAt: new Date(exp * 1000),
        requiredHeaders: { 'Content-Type': params.mimeType },
      };
    },

    async createSignedReadUrl(key: string, expiresInSeconds = 3600): Promise<string> {
      const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
      return buildSignedUrl(config.baseUrl, 'GET', key, exp, config.secret);
    },

    async head(key: string): Promise<ObjectHead | null> {
      try {
        const stat = await fs.stat(filePathFor(config.rootDir, key));
        const meta = await readMeta(config.rootDir, key);
        return {
          contentLength: stat.size,
          contentType: meta?.contentType ?? 'application/octet-stream',
          etag: String(stat.mtimeMs),
        };
      } catch (err) {
        if (isNotFound(err)) return null;
        throw err;
      }
    },

    async readRange(key: string, bytes: number): Promise<Buffer> {
      const handle = await fs.open(filePathFor(config.rootDir, key), 'r');
      try {
        const buffer = Buffer.alloc(bytes);
        const { bytesRead } = await handle.read(buffer, 0, bytes, 0);
        return buffer.subarray(0, bytesRead);
      } finally {
        await handle.close();
      }
    },

    async read(key: string): Promise<Buffer> {
      return fs.readFile(filePathFor(config.rootDir, key));
    },

    async write(key: string, body: Buffer, contentType: string): Promise<void> {
      await fs.mkdir(path.dirname(filePathFor(config.rootDir, key)), { recursive: true });
      await fs.writeFile(filePathFor(config.rootDir, key), body);
      await fs.writeFile(metaPathFor(config.rootDir, key), JSON.stringify({ contentType }));
    },

    async delete(key: string): Promise<void> {
      await fs.rm(filePathFor(config.rootDir, key), { force: true });
      await fs.rm(metaPathFor(config.rootDir, key), { force: true });
    },

    async deletePrefix(prefix: string): Promise<void> {
      await fs.rm(path.join(config.rootDir, prefix), { recursive: true, force: true });
    },
  };
}

interface StoredMeta {
  contentType: string;
}

async function readMeta(rootDir: string, key: string): Promise<StoredMeta | null> {
  try {
    const raw = await fs.readFile(metaPathFor(rootDir, key), 'utf-8');
    return JSON.parse(raw) as StoredMeta;
  } catch {
    return null;
  }
}

function isNotFound(err: unknown): boolean {
  return err instanceof Error && 'code' in err && (err as NodeJS.ErrnoException).code === 'ENOENT';
}
