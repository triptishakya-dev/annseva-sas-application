import { Router } from 'express';
import {
  createEventReportSchema,
  submitVerificationSchema,
} from '@annaconnect/shared';
import { z } from 'zod';
import {
  authenticate,
  requireRoles,
  type AuthContext,
} from '../middleware/auth';
import { DashboardError, type DashboardService } from '../services/dashboard';

const uuidSchema = z.string().uuid();

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new DashboardError(
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Invalid request payload.',
    );
  }
  return parsed.data;
}

/** Build /api/v1/dashboard router for organiser analytics and verification submissions. */
export function createDashboardRouter(options: {
  service: DashboardService;
  jwtSecret: string;
}) {
  const router = Router();
  const requireAuth = authenticate(options.jwtSecret);
  const requireOrganiser = requireRoles('ORGANISER', 'ADMIN');

  router.get('/organiser', requireAuth, requireOrganiser, async (_req, res) => {
    const auth = res.locals.auth as AuthContext;
    const dashboard = await options.service.getOrganiserDashboard(auth.userId);
    res.status(200).json({
      data: dashboard,
      requestId: res.locals.requestId,
    });
  });

  router.post(
    '/organiser/verification',
    requireAuth,
    requireOrganiser,
    async (req, res) => {
      const auth = res.locals.auth as AuthContext;
      const input = parseBody(submitVerificationSchema, req.body);
      const verification = await options.service.submitVerification(
        auth.userId,
        input,
      );
      res.status(201).json({
        data: { verification },
        requestId: res.locals.requestId,
      });
    },
  );

  return router;
}

/** Build /api/v1/events/:id/reports route for community event flagging. */
export function createEventReportRouter(options: {
  service: DashboardService;
  jwtSecret: string;
}) {
  const router = Router();
  const requireAuth = authenticate(options.jwtSecret);

  router.post('/:id/reports', requireAuth, async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params.id);
    if (!parsedId.success) {
      throw new DashboardError(400, 'VALIDATION_ERROR', 'Invalid event id.');
    }
    const auth = res.locals.auth as AuthContext;
    const input = parseBody(createEventReportSchema, req.body);
    const report = await options.service.reportEvent(
      parsedId.data,
      auth.userId,
      input,
    );
    res.status(201).json({
      data: { report },
      requestId: res.locals.requestId,
    });
  });

  return router;
}
