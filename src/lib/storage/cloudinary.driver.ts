import { v2 as cloudinary } from 'cloudinary';
import { loadEnv } from '@/config/env.js';
import type {
  CreatePresignedUploadParams,
  ObjectHead,
  PresignedUpload,
  StorageService,
} from './storage.service.js';

const env = loadEnv();

// Everything is stored as `raw`, never `auto`/`image`. Raw uploads round-trip
// byte-for-byte (no re-encoding, so HEAD size matches the declared size in
// file.service's completeUpload), keep the full key — extension included — as
// the public_id, and are delivered without Cloudinary's image-pipeline
// restrictions. `head`/`readRange`/`delete` therefore all address the object by
// the exact `key` file.service hands them.
const RESOURCE_TYPE = 'raw' as const;
const DELIVERY_TYPE = 'upload' as const;
const DEFAULT_UPLOAD_TTL_SECONDS = 15 * 60;

// env.ts's superRefine guarantees all three are set whenever STORAGE_DRIVER is
// cloudinary, and index.ts only constructs this driver in that case.
// Trimmed: a trailing newline pasted into the host's env config silently breaks
// every signature ("Invalid Signature") without changing anything visible.
const cloudName = env.CLOUDINARY_CLOUD_NAME!.trim();
const apiKey = env.CLOUDINARY_API_KEY!.trim();
const apiSecret = env.CLOUDINARY_API_SECRET!.trim();

cloudinary.config({
  cloud_name: cloudName,
  api_key: apiKey,
  api_secret: apiSecret,
  secure: true,
});

function deliveryUrl(key: string): string {
  return cloudinary.url(key, { resource_type: RESOURCE_TYPE, type: DELIVERY_TYPE, secure: true });
}

function isNotFound(err: unknown): boolean {
  const httpCode = (err as { error?: { http_code?: number }; http_code?: number })?.error?.http_code
    ?? (err as { http_code?: number })?.http_code;
  return httpCode === 404;
}

export class CloudinaryDriver implements StorageService {
  async createPresignedUpload(params: CreatePresignedUploadParams): Promise<PresignedUpload> {
    const timestamp = Math.round(Date.now() / 1000);
    const public_id = params.key;

    // Cloudinary signs the alphabetically-sorted upload params (here: public_id,
    // timestamp) with the API secret. api_key and the file itself are not signed.
    const signature = cloudinary.utils.api_sign_request({ timestamp, public_id }, apiSecret);

    const expiresInSeconds = params.expiresInSeconds ?? DEFAULT_UPLOAD_TTL_SECONDS;

    return {
      objectId: params.objectId,
      key: params.key,
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${RESOURCE_TYPE}/upload`,
      expiresAt: new Date((timestamp + expiresInSeconds) * 1000),
      requiredHeaders: {},
      uploadMethod: 'POST',
      formData: {
        api_key: apiKey,
        timestamp: timestamp.toString(),
        signature,
        public_id,
      },
    };
  }

  // Read URLs are gated at issue time by file.service (visibility policy per
  // object), so the delivered URL is an unguessable path (two UUIDs) rather than
  // an expiring signature. Cloudinary's expiring URLs need the paid token-auth
  // add-on; `expiresInSeconds` is accepted for interface parity and ignored.
  async createSignedReadUrl(key: string): Promise<string> {
    return deliveryUrl(key);
  }

  async head(key: string): Promise<ObjectHead | null> {
    try {
      const resource = await cloudinary.api.resource(key, { resource_type: RESOURCE_TYPE });
      return {
        contentLength: resource.bytes ?? 0,
        contentType: 'application/octet-stream',
        etag: resource.etag ?? String(resource.version ?? ''),
      };
    } catch (err) {
      if (isNotFound(err)) return null;
      throw err;
    }
  }

  async readRange(key: string, bytes: number): Promise<Buffer> {
    // Resolve the authoritative (versioned) delivery URL from the Admin API
    // rather than constructing one — a freshly uploaded object may not resolve
    // by bare public_id yet.
    const resource = await cloudinary.api.resource(key, { resource_type: RESOURCE_TYPE });
    const url: string = resource.secure_url ?? deliveryUrl(key);

    const res = await fetch(url, { headers: { Range: `bytes=0-${bytes - 1}` } });
    // 206 = range honoured; 200 = full body returned (still fine, we slice).
    if (res.status !== 200 && res.status !== 206) {
      throw new Error(`Cloudinary readRange failed for ${key}: ${res.status} ${res.statusText}`);
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    return buffer.subarray(0, bytes);
  }

  async delete(key: string): Promise<void> {
    await cloudinary.uploader
      .destroy(key, { resource_type: RESOURCE_TYPE, invalidate: true })
      .catch((err) => {
        if (!isNotFound(err)) throw err;
      });
  }

  async deletePrefix(prefix: string): Promise<void> {
    await cloudinary.api
      .delete_resources_by_prefix(prefix, { resource_type: RESOURCE_TYPE })
      .catch((err) => {
        if (!isNotFound(err)) throw err;
      });
  }
}
