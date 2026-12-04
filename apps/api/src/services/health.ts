import { database } from '@annaconnect/database';
import { createClient } from 'redis';
import { S3Client, HeadBucketCommand } from '@aws-sdk/client-s3';
import type { Health } from '@annaconnect/shared';
import type { Environment } from '../config/env';

export function createDependencies(env: Environment) {
  const redis = createClient({
    url: env.REDIS_URL,
    socket: { connectTimeout: 2500, reconnectStrategy: false },
  });
  redis.on('error', () => {
    /* Readiness reports failures without logging credentials. */
  });
  const storage = new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY,
      secretAccessKey: env.S3_SECRET_KEY,
    },
    maxAttempts: 1,
  });
  async function health(): Promise<Health> {
    const results = await Promise.allSettled([
      database.$queryRaw`SELECT PostGIS_Version()`,
      (async () => {
        if (!redis.isOpen) await redis.connect();
        await redis.ping();
      })(),
      storage.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }), {
        abortSignal: AbortSignal.timeout(3000),
      }),
    ]);
    const checks = {
      database: results[0]?.status === 'fulfilled',
      redis: results[1]?.status === 'fulfilled',
      storage: results[2]?.status === 'fulfilled',
    };
    return {
      status: Object.values(checks).every(Boolean) ? 'ok' : 'degraded',
      service: 'annaconnect-api',
      checks,
    };
  }
  async function close() {
    await Promise.allSettled([
      database.$disconnect(),
      redis.isOpen ? redis.quit() : Promise.resolve(),
    ]);
    storage.destroy();
  }
  return { health, close };
}
