import type { NotificationType } from '@annaconnect/shared';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';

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

/** Create a Redis-backed BullMQ queue + worker for asynchronous notification delivery. */
export function createBullMqNotificationDispatcher(options: {
  redisUrl: string;
  onProcess: (job: NotificationJobPayload) => Promise<void>;
}): NotificationDispatcher {
  const queueName = 'annaconnect-notifications';
  const queueConnection = new IORedis(options.redisUrl, {
    maxRetriesPerRequest: null,
  });
  const workerConnection = new IORedis(options.redisUrl, {
    maxRetriesPerRequest: null,
  });

  queueConnection.on('error', () => {
    /* Readiness reports Redis errors without logging credentials. */
  });
  workerConnection.on('error', () => {
    /* Readiness reports Redis errors without logging credentials. */
  });

  const queue = new Queue<NotificationJobPayload>(queueName, {
    connection: queueConnection,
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
    { connection: workerConnection, concurrency: 5 },
  );

  queue.on('error', () => {
    /* Prevent unhandled error crashes during transient Redis restarts. */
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
      await Promise.allSettled([
        workerConnection.quit(),
        queueConnection.quit(),
      ]);
    },
  };
}
