import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NotFound,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type {
  CreatePresignedUploadParams,
  ObjectHead,
  PresignedUpload,
  StorageService,
} from '@/lib/storage/storage.service.js';

export interface S3DriverConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  sessionToken?: string;
  forcePathStyle: boolean;
}

const DEFAULT_UPLOAD_TTL_SECONDS = 15 * 60; // api/files.md: upload URLs are valid for 15 minutes.

async function streamToBuffer(body: unknown): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Buffer | Uint8Array>) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export function createS3Driver(config: S3DriverConfig): StorageService {
  if (Boolean(config.accessKeyId) !== Boolean(config.secretAccessKey)) {
    throw new Error('S3 accessKeyId and secretAccessKey must be supplied together');
  }
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    // SDK v3.729+ adds a CRC32 checksum to every PutObject by default. In a presigned URL that
    // checksum is computed over an empty body (x-amz-checksum-crc32=AAAAAA==), so S3 rejects
    // every real file the browser PUTs. Only add checksums where the S3 API requires them.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    // Omitting credentials enables the SDK chain, including renewable EC2 role
    // credentials. Explicit credentials remain available for local MinIO.
    ...(config.accessKeyId && config.secretAccessKey ? {
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
        ...(config.sessionToken ? { sessionToken: config.sessionToken } : {}),
      },
    } : {}),
  });

  return {
    async createPresignedUpload(params: CreatePresignedUploadParams): Promise<PresignedUpload> {
      const expiresInSeconds = params.expiresInSeconds ?? DEFAULT_UPLOAD_TTL_SECONDS;
      const command = new PutObjectCommand({
        Bucket: config.bucket,
        Key: params.key,
        ContentType: params.mimeType,
        ...(params.sizeBytes !== undefined ? { ContentLength: params.sizeBytes } : {}),
      });
      const uploadUrl = await getSignedUrl(client, command, {
        expiresIn: expiresInSeconds,
        // Without this the SDK leaves content-length unsigned, and any size would be accepted.
        ...(params.sizeBytes !== undefined ? { unhoistableHeaders: new Set(['content-length']) } : {}),
      });

      return {
        objectId: params.objectId,
        key: params.key,
        uploadUrl,
        expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
        requiredHeaders: { 'Content-Type': params.mimeType },
      };
    },

    async createSignedReadUrl(key: string, expiresInSeconds = 3600): Promise<string> {
      const command = new GetObjectCommand({ Bucket: config.bucket, Key: key });
      return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
    },

    async head(key: string): Promise<ObjectHead | null> {
      try {
        const result = await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }));
        return {
          contentLength: result.ContentLength ?? 0,
          contentType: result.ContentType ?? 'application/octet-stream',
          etag: result.ETag ?? '',
        };
      } catch (err) {
        if (err instanceof NotFound) return null;
        if (err instanceof Error && err.name === 'NotFound') return null;
        throw err;
      }
    },

    async readRange(key: string, bytes: number): Promise<Buffer> {
      const result = await client.send(
        new GetObjectCommand({ Bucket: config.bucket, Key: key, Range: `bytes=0-${bytes - 1}` }),
      );
      return streamToBuffer(result.Body);
    },

    async read(key: string): Promise<Buffer> {
      const result = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
      return streamToBuffer(result.Body);
    },

    async write(key: string, body: Buffer, contentType: string): Promise<void> {
      await client.send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: body, ContentType: contentType }));
    },

    async delete(key: string): Promise<void> {
      await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    },

    async deletePrefix(prefix: string): Promise<void> {
      let continuationToken: string | undefined;
      do {
        const listed = await client.send(
          new ListObjectsV2Command({
            Bucket: config.bucket,
            Prefix: prefix,
            ContinuationToken: continuationToken,
          }),
        );
        const keys = (listed.Contents ?? [])
          .map((o) => o.Key)
          .filter((key): key is string => typeof key === 'string');

        // Single deletes, not the bulk DeleteObjects API: some S3-compatible
        // providers (MinIO) require a Content-MD5 header on bulk delete that the
        // SDK doesn't send by default. deletePrefix isn't a hot path.
        for (const key of keys) {
          await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
        }

        continuationToken = listed.IsTruncated ? listed.NextContinuationToken : undefined;
      } while (continuationToken);
    },
  };
}
