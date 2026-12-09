import { Router } from 'express';
import {
  moderateReportSchema,
  reportStatusSchema,
  reviewVerificationSchema,
  updateUserStatusSchema,
  verificationStatusSchema,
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

function parseUuidParam(value: string | string[] | undefined, label: string): string {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = uuidSchema.safeParse(raw);
  if (!parsed.success) {
    throw new DashboardError(400, 'VALIDATION_ERROR', `Invalid ${label}.`);
  }
  return parsed.data;
}

/** Build /api/v1/admin router strictly restricted to ADMIN role. */
export function createAdminRouter(options: {
  service: DashboardService;
  jwtSecret: string;
}) {
  const router = Router();
  router.use(authenticate(options.jwtSecret), requireRoles('ADMIN'));

  router.get('/overview', async (_req, res) => {
    const overview = await options.service.getAdminOverview();
    res.status(200).json({
      data: overview,
      requestId: res.locals.requestId,
    });
  });

  router.get('/verifications', async (req, res) => {
    const rawStatus = req.query.status;
    let status: z.infer<typeof verificationStatusSchema> | undefined;
    if (typeof rawStatus === 'string' && rawStatus.length > 0) {
      status = parseBody(verificationStatusSchema, rawStatus);
    }
    const verifications = await options.service.listVerifications(status);
    res.status(200).json({
      data: { verifications },
      requestId: res.locals.requestId,
    });
  });

  router.post('/verifications/:id/review', async (req, res) => {
    const verificationId = parseUuidParam(req.params.id, 'verification id');
    const auth = res.locals.auth as AuthContext;
    const input = parseBody(reviewVerificationSchema, req.body);
    const verification = await options.service.reviewVerification(
      verificationId,
      auth.userId,
      input,
    );
    res.status(200).json({
      data: { verification },
      requestId: res.locals.requestId,
    });
  });

  router.get('/reports', async (req, res) => {
    const rawStatus = req.query.status;
    let status: z.infer<typeof reportStatusSchema> | undefined;
    if (typeof rawStatus === 'string' && rawStatus.length > 0) {
      status = parseBody(reportStatusSchema, rawStatus);
    }
    const reports = await options.service.listReports(status);
    res.status(200).json({
      data: { reports },
      requestId: res.locals.requestId,
    });
  });

  router.post('/reports/:id/moderate', async (req, res) => {
    const reportId = parseUuidParam(req.params.id, 'report id');
    const auth = res.locals.auth as AuthContext;
    const input = parseBody(moderateReportSchema, req.body);
    const report = await options.service.moderateReport(
      reportId,
      auth.userId,
      input,
    );
    res.status(200).json({
      data: { report },
      requestId: res.locals.requestId,
    });
  });

  router.get('/users', async (_req, res) => {
    const users = await options.service.listUsers();
    res.status(200).json({
      data: { users },
      requestId: res.locals.requestId,
    });
  });

  router.patch('/users/:id/status', async (req, res) => {
    const targetUserId = parseUuidParam(req.params.id, 'user id');
    const auth = res.locals.auth as AuthContext;
    const input = parseBody(updateUserStatusSchema, req.body);
    const user = await options.service.updateUserStatus(
      targetUserId,
      auth.userId,
      input,
    );
    res.status(200).json({
      data: { user },
      requestId: res.locals.requestId,
    });
  });

  return router;
}
