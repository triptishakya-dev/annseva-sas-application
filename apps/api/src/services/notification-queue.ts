import type { NotificationType } from '@annaconnect/shared';
import { Queue, Worker } from 'bullmq';

export type NotificationJobPayload = {
  userIds: string[];
  eventId: string | null;
  type: NotificationType;
  title: string;
  body: string;
};

export interface NotificationDispatcher {
  enqueue(job: NotificationJobPayload): Promise<void>;
  close(): Promise<void>;
}

/** Synchronous inline dispatcher for unit/Supertest harnesses without Redis. */
export function createInlineNotificationDispatcher(
  onProcess: (job: NotificationJobPayload) => Promise<void>,
): NotificationDispatcher {
  return {
    async enqueue(job) {
      await onProcess(job);
    },
    async close() {},
  };
}

function parseRedisConnection(redisUrl: string) {
  const parsed = new URL(redisUrl);
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 6379,
    ...(parsed.username ? { username: decodeURIComponent(parsed.username) } : {}),
    ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
    ...(parsed.protocol === 'rediss:' ? { tls: {} } : {}),
    maxRetriesPerRequest: null as null,
  };
}

/** Create a Redis-backed BullMQ queue + worker for asynchronous notification delivery. */
export function createBullMqNotificationDispatcher(options: {
  redisUrl: string;
  onProcess: (job: NotificationJobPayload) => Promise<void>;
}): NotificationDispatcher {
  const connection = parseRedisConnection(options.redisUrl);
  const queueName = 'annaconnect-notifications';

  const queue = new Queue<NotificationJobPayload>(queueName, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    },
  });

  const worker = new Worker<NotificationJobPayload>(
    queueName,
    async (job) => {
      await options.onProcess(job.data);
    },
    { connection, concurrency: 5 },
  );

  queue.on('error', () => {
    /* Readiness and logs surface Redis errors without leaking credentials. */
  });
  worker.on('error', () => {
    /* Prevent unhandled error crashes during transient Redis restarts. */
  });

  return {
    async enqueue(payload) {
      if (payload.userIds.length === 0) return;
      await queue.add(payload.type, payload);
    },
    async close() {
      await Promise.allSettled([worker.close(), queue.close()]);
    },
  };
}
