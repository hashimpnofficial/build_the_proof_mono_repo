import { v2 as cloudinary } from 'cloudinary';
import { loadEnv } from '@/config/env.js';
const env = loadEnv();
import type { StorageService, CreatePresignedUploadParams, PresignedUpload, ObjectHead } from './storage.service.js';

export class CloudinaryDriver implements StorageService {
  constructor() {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME!,
      api_key: env.CLOUDINARY_API_KEY!,
      api_secret: env.CLOUDINARY_API_SECRET!,
    });
  }

  async createPresignedUpload(params: CreatePresignedUploadParams): Promise<PresignedUpload> {
    const timestamp = Math.round(new Date().getTime() / 1000);
    // Cloudinary uses public_id for identifying resources. We'll use the 'key' (without extension) 
    // as public_id, or just the whole key. It's best to use the exact key.
    const public_id = params.key;

    // Create the signature for the direct upload
    const signature = cloudinary.utils.api_sign_request(
      {
        timestamp,
        public_id,
        // we can restrict resource_type based on mimeType if we wanted, but auto is safest
      },
      env.CLOUDINARY_API_SECRET!
    );

    return {
      objectId: params.objectId,
      key: params.key,
      uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/auto/upload`,
      expiresAt: new Date((timestamp + (params.expiresInSeconds ?? env.STORAGE_SIGNED_URL_TTL)) * 1000),
      requiredHeaders: {},
      uploadMethod: 'POST',
      formData: {
        api_key: env.CLOUDINARY_API_KEY!,
        timestamp: timestamp.toString(),
        signature,
        public_id,
      },
    };
  }

  async createSignedReadUrl(key: string, expiresInSeconds?: number): Promise<string> {
    const ttl = expiresInSeconds ?? env.STORAGE_PRIVATE_URL_TTL;

    // Cloudinary signed URL logic (using their SDK to generate delivery URL with signature)
    const url = cloudinary.url(key, {
      sign_url: true,
      auth_token: {
        key: env.CLOUDINARY_API_SECRET!,
        duration: ttl,
      }
    });

    return url;
  }

  async head(key: string): Promise<ObjectHead | null> {
    try {
      // Cloudinary Admin API to get resource details
      const result = await cloudinary.api.resource(key, { resource_type: 'image' }).catch(() => null)
        || await cloudinary.api.resource(key, { resource_type: 'raw' }).catch(() => null)
        || await cloudinary.api.resource(key, { resource_type: 'video' }).catch(() => null);

      if (!result) return null;

      return {
        contentLength: result.bytes,
        contentType: result.format ? `image/${result.format}` : 'application/octet-stream', // Approximated
        etag: result.etag || result.version.toString(),
      };
    } catch {
      return null;
    }
  }

  async readRange(key: string, bytes: number): Promise<Buffer> {
    const url = await this.createSignedReadUrl(key, 60);
    const res = await fetch(url, { headers: { Range: `bytes=0-${bytes - 1}` } });
    if (!res.ok) throw new Error(`Failed to read range from Cloudinary: ${res.statusText}`);
    return Buffer.from(await res.arrayBuffer());
  }

  async delete(key: string): Promise<void> {
    // We attempt deletion across all types since we used 'auto' for upload
    await cloudinary.api.delete_resources([key], { type: 'upload', resource_type: 'image' }).catch(() => {});
    await cloudinary.api.delete_resources([key], { type: 'upload', resource_type: 'raw' }).catch(() => {});
    await cloudinary.api.delete_resources([key], { type: 'upload', resource_type: 'video' }).catch(() => {});
  }

  async deletePrefix(prefix: string): Promise<void> {
    await cloudinary.api.delete_resources_by_prefix(prefix, { resource_type: 'image' }).catch(() => {});
    await cloudinary.api.delete_resources_by_prefix(prefix, { resource_type: 'raw' }).catch(() => {});
    await cloudinary.api.delete_resources_by_prefix(prefix, { resource_type: 'video' }).catch(() => {});
  }
}
