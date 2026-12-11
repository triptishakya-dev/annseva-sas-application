import { createServer } from 'node:http';
import { createApp } from './app';
import { createReviewService } from './services/reviews';
import { createPrismaReviewStore } from './services/review-store';
import { parseEnv } from './config/env';
import { createAuthService } from './services/auth';
import { createPrismaAuthStore } from './services/auth-store';
import { createDashboardService } from './services/dashboard';
import { createPrismaDashboardStore } from './services/dashboard-store';
import {
  createConsoleEmailAdapter,
  createWebhookEmailAdapter,
} from './services/email';
import { createEventService } from './services/events';
import { createPrismaEventStore } from './services/event-store';
import { createDependencies } from './services/health';
import {
  createBullMqNotificationDispatcher,
  type NotificationDispatcher,
} from './services/notification-queue';
import { createPrismaNotificationStore } from './services/notification-store';
import { createNotificationService } from './services/notifications';
import {
  createSocketIoRealtimeHub,
  type RealtimeHub,
} from './services/realtime';
import { createS3StorageService } from './services/storage';

const env = parseEnv(process.env);
const dependencies = createDependencies(env);
const storage = createS3StorageService(env);
let realtimeRef: RealtimeHub | null = null;
let dispatcherRef: NotificationDispatcher | null = null;

const emailAdapter = env.EMAIL_WEBHOOK_URL
  ? createWebhookEmailAdapter(env.EMAIL_WEBHOOK_URL, env.EMAIL_FROM)
  : createConsoleEmailAdapter();

const notificationService = createNotificationService({
  store: createPrismaNotificationStore(),
  email: emailAdapter,
  dispatcher: {
    async enqueue(job) {
      await dispatcherRef?.enqueue(job);
    },
    async close() {
      await dispatcherRef?.close();
    },
  },
});

dispatcherRef = createBullMqNotificationDispatcher({
  redisUrl: env.REDIS_URL,
  onProcess: notificationService.processJob,
});

const authService = createAuthService({
  store: createPrismaAuthStore(),
  jwtSecret: env.JWT_ACCESS_SECRET,
  accessTokenTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
  refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
});
const eventService = createEventService({
  store: createPrismaEventStore(),
  storage,
  realtime: {
    emitAvailabilityUpdated(payload) {
      realtimeRef?.emitAvailabilityUpdated(payload);
    },
    emitVisitorReportAdded(payload) {
      realtimeRef?.emitVisitorReportAdded(payload);
    },
    async close() {
      await realtimeRef?.close();
    },
  },
  notifications: notificationService,
});
const dashboardService = createDashboardService(
  createPrismaDashboardStore(),
  notificationService,
);
const app = createApp({
  origin: env.WEB_ORIGIN,
  health: dependencies.health,
  trustProxy: env.TRUST_PROXY,
  metricsToken: env.METRICS_TOKEN,
  auth: {
    service: authService,
    jwtSecret: env.JWT_ACCESS_SECRET,
  },
  events: {
    service: eventService,
    jwtSecret: env.JWT_ACCESS_SECRET,
  },
  dashboard: {
    service: dashboardService,
    jwtSecret: env.JWT_ACCESS_SECRET,
  },
  reviews: {
    service: createReviewService(createPrismaReviewStore()),
    jwtSecret: env.JWT_ACCESS_SECRET,
  },
  notifications: {
    service: notificationService,
    jwtSecret: env.JWT_ACCESS_SECRET,
  },
});
const server = createServer(app);
realtimeRef = createSocketIoRealtimeHub(server, { origin: env.WEB_ORIGIN });
server.listen(env.PORT, '0.0.0.0', () =>
  console.info(`AnnaConnect API listening on port ${env.PORT}`),
);
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  const timeout = setTimeout(() => process.exit(1), 10_000).unref();
  void (async () => {
    await realtimeRef?.close();
    await dispatcherRef?.close();
    server.close(async () => {
      await dependencies.close();
      storage.close();
      clearTimeout(timeout);
      process.exit(0);
    });
  })();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
