import { Router } from 'express';
import {
  registerDeviceTokenSchema,
  updateNotificationPreferenceSchema,
} from '@annaconnect/shared';
import { z } from 'zod';
import { authenticate, type AuthContext } from '../middleware/auth';
import {
  NotificationError,
  type NotificationService,
} from '../services/notifications';

const uuidSchema = z.string().uuid();

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new NotificationError(
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Invalid request payload.',
    );
  }
  return parsed.data;
}

function parseUuidParam(value: string | string[] | undefined, label: string): string {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = uuidSchema.safeParse(raw);
  if (!parsed.success) {
    throw new NotificationError(400, 'VALIDATION_ERROR', `Invalid ${label}.`);
  }
  return parsed.data;
}

/** Build /api/v1/notifications router for inbox, preferences, and device tokens. */
export function createNotificationsRouter(options: {
  service: NotificationService;
  jwtSecret: string;
}) {
  const router = Router();
  router.use(authenticate(options.jwtSecret));

  router.get('/', async (req, res) => {
    const auth = res.locals.auth as AuthContext;
    const unreadOnly = req.query.unreadOnly === 'true';
    const result = await options.service.listNotifications(
      auth.userId,
      unreadOnly,
    );
    res.status(200).json({
      data: result,
      requestId: res.locals.requestId,
    });
  });

  router.post('/read-all', async (_req, res) => {
    const auth = res.locals.auth as AuthContext;
    const result = await options.service.markAllRead(auth.userId);
    res.status(200).json({
      data: result,
      requestId: res.locals.requestId,
    });
  });

  router.post('/:id/read', async (req, res) => {
    const notificationId = parseUuidParam(req.params.id, 'notification id');
    const auth = res.locals.auth as AuthContext;
    const notification = await options.service.markRead(
      notificationId,
      auth.userId,
    );
    res.status(200).json({
      data: { notification },
      requestId: res.locals.requestId,
    });
  });

  router.get('/preferences', async (_req, res) => {
    const auth = res.locals.auth as AuthContext;
    const preferences = await options.service.getPreferences(auth.userId);
    res.status(200).json({
      data: { preferences },
      requestId: res.locals.requestId,
    });
  });

  router.patch('/preferences', async (req, res) => {
    const auth = res.locals.auth as AuthContext;
    const input = parseBody(updateNotificationPreferenceSchema, req.body);
    const preferences = await options.service.updatePreferences(
      auth.userId,
      input,
    );
    res.status(200).json({
      data: { preferences },
      requestId: res.locals.requestId,
    });
  });

  router.get('/devices', async (_req, res) => {
    const auth = res.locals.auth as AuthContext;
    const devices = await options.service.listDeviceTokens(auth.userId);
    res.status(200).json({
      data: { devices },
      requestId: res.locals.requestId,
    });
  });

  router.post('/devices', async (req, res) => {
    const auth = res.locals.auth as AuthContext;
    const input = parseBody(registerDeviceTokenSchema, req.body);
    const device = await options.service.registerDeviceToken(
      auth.userId,
      input,
    );
    res.status(201).json({
      data: { device },
      requestId: res.locals.requestId,
    });
  });

  router.delete('/devices/:id', async (req, res) => {
    const deviceId = parseUuidParam(req.params.id, 'device id');
    const auth = res.locals.auth as AuthContext;
    await options.service.removeDeviceToken(deviceId, auth.userId);
    res.status(200).json({
      data: { deleted: true },
      requestId: res.locals.requestId,
    });
  });

  return router;
}
