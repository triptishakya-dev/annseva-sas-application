import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import type { Health } from '@annaconnect/shared';
import { AppError } from './errors';
import { createAdminRouter } from './routes/admin';
import { createAuthRouter } from './routes/auth';
import {
  createDashboardRouter,
  createEventReportRouter,
} from './routes/dashboard';
import { createEventsRouter } from './routes/events';
import { createReviewsRouter } from './routes/reviews';
import type { ReviewService } from './services/reviews';
import { createNotificationsRouter } from './routes/notifications';
import type { AuthService } from './services/auth';
import type { DashboardService } from './services/dashboard';
import type { EventService } from './services/events';
import { createMetricsRegistry, isMetricsAuthorized } from './services/metrics';
import type { NotificationService } from './services/notifications';

export function createApp(options: {
  origin: string;
  health: () => Promise<Health>;
  trustProxy?: string;
  metricsToken?: string;
  auth?: {
    service: AuthService;
    jwtSecret: string;
    rateLimitMax?: number;
  };
  events?: {
    service: EventService;
    jwtSecret: string;
  };
  dashboard?: {
    service: DashboardService;
    jwtSecret: string;
  };
  reviews?: { service: ReviewService; jwtSecret: string };
  notifications?: {
    service: NotificationService;
    jwtSecret: string;
  };
}) {
  const app = express();
  const metrics = createMetricsRegistry();
  app.disable('x-powered-by');
  if (options.trustProxy) {
    const hops = Number(options.trustProxy);
    app.set(
      'trust proxy',
      Number.isInteger(hops) && hops >= 0 ? hops : options.trustProxy,
    );
  }
  app.use(metrics.middleware);
  app.use(helmet());
  app.get('/metrics', (req, res) => {
    if (!isMetricsAuthorized(req.headers.authorization, options.metricsToken)) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Metrics authorization required.',
        },
      });
      return;
    }
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.status(200).send(metrics.renderPrometheusText());
  });
  app.use(
    cors({
      origin(requestOrigin, callback) {
        if (!requestOrigin || requestOrigin === options.origin) {
          callback(null, requestOrigin ?? options.origin);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use((_req, res, next) => {
    res.locals.requestId = randomUUID();
    res.setHeader('X-Request-Id', res.locals.requestId);
    next();
  });
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, res) =>
        res.status(429).json({
          error: { code: 'RATE_LIMITED', message: 'Please try again later.' },
          requestId: res.locals.requestId,
        }),
    }),
  );
  app.use(express.json({ limit: '64kb' }));
  app.get('/api/v1/health/live', (_req, res) =>
    res.json({ data: { status: 'ok' }, requestId: res.locals.requestId }),
  );
  app.get('/api/v1/health/ready', async (_req, res) => {
    const health = await options.health();
    res
      .status(health.status === 'ok' ? 200 : 503)
      .json({ data: health, requestId: res.locals.requestId });
  });
  if (options.auth) {
    app.use(
      '/api/v1/auth',
      rateLimit({
        windowMs: 60_000,
        limit: options.auth.rateLimitMax ?? 30,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (_req, res) =>
          res.status(429).json({
            error: {
              code: 'RATE_LIMITED',
              message: 'Too many authentication attempts. Please wait.',
            },
            requestId: res.locals.requestId,
          }),
      }),
      createAuthRouter({
        service: options.auth.service,
        jwtSecret: options.auth.jwtSecret,
      }),
    );
  }
  if (options.dashboard) {
    app.use(
      '/api/v1/events',
      createEventReportRouter({
        service: options.dashboard.service,
        jwtSecret: options.dashboard.jwtSecret,
      }),
    );
    app.use(
      '/api/v1/dashboard',
      createDashboardRouter({
        service: options.dashboard.service,
        jwtSecret: options.dashboard.jwtSecret,
      }),
    );
    app.use(
      '/api/v1/admin',
      createAdminRouter({
        service: options.dashboard.service,
        jwtSecret: options.dashboard.jwtSecret,
      }),
    );
  }
  if (options.events) {
    app.use(
      '/api/v1/events',
      createEventsRouter({
        service: options.events.service,
        jwtSecret: options.events.jwtSecret,
      }),
    );
  }
  if (options.reviews) {
    app.use('/api/v1/reviews', createReviewsRouter(options.reviews));
  }
  if (options.notifications) {
    app.use(
      '/api/v1/notifications',
      createNotificationsRouter({
        service: options.notifications.service,
        jwtSecret: options.notifications.jwtSecret,
      }),
    );
  }
  app.use((_req, res) =>
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Route not found.' },
      requestId: res.locals.requestId,
    }),
  );
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    void _next; // Express requires four parameters to recognise an error handler.
    if (error instanceof AppError) {
      res.status(error.status).json({
        error: { code: error.code, message: error.message },
        requestId: res.locals.requestId,
      });
      return;
    }
    const status =
      error?.type === 'entity.too.large'
        ? 413
        : error instanceof SyntaxError
          ? 400
          : 500;
    res.status(status).json({
      error: {
        code: status === 500 ? 'INTERNAL_ERROR' : 'INVALID_REQUEST',
        message:
          status === 500
            ? 'An unexpected error occurred.'
            : 'Invalid request body.',
      },
      requestId: res.locals.requestId,
    });
  };
  app.use(errors);
  return app;
}
