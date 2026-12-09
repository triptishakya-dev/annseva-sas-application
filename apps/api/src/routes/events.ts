import express, { Router } from 'express';
import {
  ALLOWED_EVENT_IMAGE_MIME_TYPES,
  createEventSchema,
  discoverEventsQuerySchema,
  MAX_EVENT_IMAGE_BYTES,
  updateAvailabilitySchema,
  updateEventSchema,
  visitorConfirmationSchema,
} from '@annaconnect/shared';
import { z } from 'zod';
import {
  authenticate,
  optionalAuthenticate,
  requireRoles,
  type AuthContext,
} from '../middleware/auth';
import { EventError, type EventService } from '../services/events';

const uuidSchema = z.string().uuid();

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const firstMessage =
      parsed.error.issues[0]?.message ?? 'Invalid request payload.';
    throw new EventError(400, 'VALIDATION_ERROR', firstMessage);
  }
  return parsed.data;
}

function safeDecodeHeader(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parseUuidParam(value: string | string[] | undefined, label: string): string {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = uuidSchema.safeParse(raw);
  if (!parsed.success) {
    throw new EventError(400, 'VALIDATION_ERROR', `Invalid ${label}.`);
  }
  return parsed.data;
}

/** Build /api/v1/events router for Phase 3 event management, menus, and private images. */
export function createEventsRouter(options: {
  service: EventService;
  jwtSecret: string;
}) {
  const router = Router();
  const requireAuth = authenticate(options.jwtSecret);
  const optionalAuth = optionalAuthenticate(options.jwtSecret);
  const requireOrganiser = requireRoles('ORGANISER', 'ADMIN');

  router.get('/', optionalAuth, async (req, res) => {
    const query = parseBody(discoverEventsQuerySchema, req.query);
    const auth = res.locals.auth as AuthContext | undefined;
    const events = await options.service.discoverEvents(query, auth);
    res.status(200).json({
      data: { events },
      requestId: res.locals.requestId,
    });
  });

  router.get('/categories', async (_req, res) => {
    const categories = await options.service.listCategories();
    res.status(200).json({
      data: { categories },
      requestId: res.locals.requestId,
    });
  });

  router.get('/favourites', requireAuth, async (_req, res) => {
    const auth = res.locals.auth as AuthContext;
    const events = await options.service.listFavourites(auth);
    res.status(200).json({
      data: { events },
      requestId: res.locals.requestId,
    });
  });

  router.get('/mine', requireAuth, requireOrganiser, async (_req, res) => {
    const auth = res.locals.auth as AuthContext;
    const events = await options.service.listMyEvents(auth);
    res.status(200).json({
      data: { events },
      requestId: res.locals.requestId,
    });
  });

  router.post('/', requireAuth, requireOrganiser, async (req, res) => {
    const auth = res.locals.auth as AuthContext;
    const input = parseBody(createEventSchema, req.body);
    const event = await options.service.createEvent(auth, input);
    res.status(201).json({
      data: { event },
      requestId: res.locals.requestId,
    });
  });

  router.get('/:id', optionalAuth, async (req, res) => {
    const eventId = parseUuidParam(req.params.id, 'event id');
    const auth = res.locals.auth as AuthContext | undefined;
    const viewerKey = `${req.ip ?? ''}|${req.headers['user-agent'] ?? ''}`;
    const event = await options.service.getEvent(eventId, auth, viewerKey);
    res.status(200).json({
      data: { event },
      requestId: res.locals.requestId,
    });
  });

  router.post('/:id/favourite', requireAuth, async (req, res) => {
    const eventId = parseUuidParam(req.params.id, 'event id');
    const auth = res.locals.auth as AuthContext;
    const result = await options.service.favouriteEvent(eventId, auth);
    res.status(200).json({
      data: result,
      requestId: res.locals.requestId,
    });
  });

  router.delete('/:id/favourite', requireAuth, async (req, res) => {
    const eventId = parseUuidParam(req.params.id, 'event id');
    const auth = res.locals.auth as AuthContext;
    const result = await options.service.unfavouriteEvent(eventId, auth);
    res.status(200).json({
      data: result,
      requestId: res.locals.requestId,
    });
  });

  router.get('/:id/availability', optionalAuth, async (req, res) => {
    const eventId = parseUuidParam(req.params.id, 'event id');
    const auth = res.locals.auth as AuthContext | undefined;
    const feed = await options.service.getAvailabilityFeed(eventId, auth);
    res.status(200).json({
      data: feed,
      requestId: res.locals.requestId,
    });
  });

  router.post(
    '/:id/availability',
    requireAuth,
    requireOrganiser,
    async (req, res) => {
      const eventId = parseUuidParam(req.params.id, 'event id');
      const auth = res.locals.auth as AuthContext;
      const input = parseBody(updateAvailabilitySchema, req.body);
      const result = await options.service.updateAvailability(
        eventId,
        auth,
        input,
      );
      res.status(200).json({
        data: result,
        requestId: res.locals.requestId,
      });
    },
  );

  router.post('/:id/confirmations', requireAuth, async (req, res) => {
    const eventId = parseUuidParam(req.params.id, 'event id');
    const auth = res.locals.auth as AuthContext;
    const input = parseBody(visitorConfirmationSchema, req.body);
    const report = await options.service.submitVisitorConfirmation(
      eventId,
      auth,
      input,
    );
    res.status(201).json({
      data: { report },
      requestId: res.locals.requestId,
    });
  });

  router.patch('/:id', requireAuth, requireOrganiser, async (req, res) => {
    const eventId = parseUuidParam(req.params.id, 'event id');
    const auth = res.locals.auth as AuthContext;
    const input = parseBody(updateEventSchema, req.body);
    const event = await options.service.updateEvent(eventId, auth, input);
    res.status(200).json({
      data: { event },
      requestId: res.locals.requestId,
    });
  });

  router.post(
    '/:id/publish',
    requireAuth,
    requireOrganiser,
    async (req, res) => {
      const eventId = parseUuidParam(req.params.id, 'event id');
      const auth = res.locals.auth as AuthContext;
      const event = await options.service.publishEvent(eventId, auth);
      res.status(200).json({
        data: { event },
        requestId: res.locals.requestId,
      });
    },
  );

  router.post(
    '/:id/cancel',
    requireAuth,
    requireOrganiser,
    async (req, res) => {
      const eventId = parseUuidParam(req.params.id, 'event id');
      const auth = res.locals.auth as AuthContext;
      const event = await options.service.cancelEvent(eventId, auth);
      res.status(200).json({
        data: { event },
        requestId: res.locals.requestId,
      });
    },
  );

  router.post(
    '/:id/images',
    requireAuth,
    requireOrganiser,
    express.raw({
      type: [...ALLOWED_EVENT_IMAGE_MIME_TYPES, 'application/octet-stream'],
      limit: MAX_EVENT_IMAGE_BYTES,
    }),
    async (req, res) => {
      const eventId = parseUuidParam(req.params.id, 'event id');
      const auth = res.locals.auth as AuthContext;
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const declaredMimeType =
        (typeof req.headers['content-type'] === 'string'
          ? req.headers['content-type']
          : '') || '';
      const rawAlt = req.headers['x-image-alt'];
      const altText =
        typeof rawAlt === 'string' ? safeDecodeHeader(rawAlt) : undefined;

      const image = await options.service.uploadImage(eventId, auth, {
        buffer,
        declaredMimeType,
        altText,
      });

      res.status(201).json({
        data: { image },
        requestId: res.locals.requestId,
      });
    },
  );

  router.get('/:id/images/:imageId', optionalAuth, async (req, res) => {
    const eventId = parseUuidParam(req.params.id, 'event id');
    const imageId = parseUuidParam(req.params.imageId, 'image id');
    const auth = res.locals.auth as AuthContext | undefined;
    const file = await options.service.getImage(eventId, imageId, auth);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.status(200).send(file.body);
  });

  router.delete(
    '/:id/images/:imageId',
    requireAuth,
    requireOrganiser,
    async (req, res) => {
      const eventId = parseUuidParam(req.params.id, 'event id');
      const imageId = parseUuidParam(req.params.imageId, 'image id');
      const auth = res.locals.auth as AuthContext;
      await options.service.deleteImage(eventId, imageId, auth);
      res.status(200).json({
        data: { deleted: true },
        requestId: res.locals.requestId,
      });
    },
  );

  return router;
}
