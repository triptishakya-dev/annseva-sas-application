import { createServer } from 'node:http';
import { createApp } from './app';
import { parseEnv } from './config/env';
import { createAuthService } from './services/auth';
import { createPrismaAuthStore } from './services/auth-store';
import { createDashboardService } from './services/dashboard';
import { createPrismaDashboardStore } from './services/dashboard-store';
import { createEventService } from './services/events';
import { createPrismaEventStore } from './services/event-store';
import { createDependencies } from './services/health';
import {
  createSocketIoRealtimeHub,
  type RealtimeHub,
} from './services/realtime';
import { createS3StorageService } from './services/storage';

const env = parseEnv(process.env);
const dependencies = createDependencies(env);
const storage = createS3StorageService(env);
let realtimeRef: RealtimeHub | null = null;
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
});
const dashboardService = createDashboardService(createPrismaDashboardStore());
const app = createApp({
  origin: env.WEB_ORIGIN,
  health: dependencies.health,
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
