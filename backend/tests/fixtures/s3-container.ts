import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { LocalstackContainer, type StartedLocalStackContainer } from '@testcontainers/localstack';

/**
 * S3-compatible storage for integration tests.
 *
 * minio/minio is no longer published on Docker Hub or Quay (see deployment/EC2-DEPLOY.md and #1),
 * so the storage tests run against LocalStack's S3 instead. The version is pinned: newer LocalStack
 * releases may require an auth token. S3_SKIP_SIGNATURE_VALIDATION=0 makes LocalStack verify SigV4
 * signatures like real S3, which the presigned-upload size tests (BTP-QA-048) depend on.
 */
export const S3_TEST_IMAGE = 'localstack/localstack:4.4';

export interface TestS3 {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  stop(): Promise<void>;
}

export async function startTestS3(): Promise<TestS3> {
  const container: StartedLocalStackContainer = await new LocalstackContainer(S3_TEST_IMAGE)
    .withEnvironment({ SERVICES: 's3', S3_SKIP_SIGNATURE_VALIDATION: '0' })
    .start();
  return {
    endpoint: container.getConnectionUri(),
    region: 'us-east-1',
    // LocalStack's default credentials; with signature validation on, requests must be signed with these.
    accessKeyId: 'test',
    secretAccessKey: 'test',
    stop: async () => { await container.stop(); },
  };
}

export async function createTestBucket(s3: TestS3, bucket: string): Promise<void> {
  const client = new S3Client({
    endpoint: s3.endpoint,
    region: s3.region,
    forcePathStyle: true,
    credentials: { accessKeyId: s3.accessKeyId, secretAccessKey: s3.secretAccessKey },
  });
  await client.send(new CreateBucketCommand({ Bucket: bucket }));
}
