import {
  S3Client,
  CreateBucketCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
const client = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY,
    secretAccessKey: process.env.S3_SECRET_KEY,
  },
});
try {
  try {
    await client.send(new HeadBucketCommand({ Bucket: process.env.S3_BUCKET }));
  } catch (error) {
    if (error.$metadata?.httpStatusCode !== 404) throw error;
    await client.send(
      new CreateBucketCommand({ Bucket: process.env.S3_BUCKET }),
    );
  }
  console.info('Private event storage bucket is ready.');
} catch {
  console.error(
    'Storage initialization failed. Check service health and credentials.',
  );
  process.exitCode = 1;
} finally {
  client.destroy();
}
