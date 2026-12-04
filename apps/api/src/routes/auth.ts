import { Router } from 'express';
import {
  loginSchema,
  refreshTokenSchema,
  registerSchema,
} from '@annaconnect/shared';
import type { z } from 'zod';
import { authenticate, type AuthContext } from '../middleware/auth';
import { AuthError, type AuthService } from '../services/auth';

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const firstMessage =
      parsed.error.issues[0]?.message ?? 'Invalid request payload.';
    throw new AuthError(400, 'VALIDATION_ERROR', firstMessage);
  }
  return parsed.data;
}

/** Build /api/v1/auth router for registration, login, token rotation, and RBAC identity. */
export function createAuthRouter(options: {
  service: AuthService;
  jwtSecret: string;
}) {
  const router = Router();
  const requireAuth = authenticate(options.jwtSecret);

  router.post('/register', async (req, res) => {
    const input = parseBody(registerSchema, req.body);
    const session = await options.service.register(input);
    res.status(201).json({
      data: session,
      requestId: res.locals.requestId,
    });
  });

  router.post('/login', async (req, res) => {
    const input = parseBody(loginSchema, req.body);
    const session = await options.service.login(input);
    res.status(200).json({
      data: session,
      requestId: res.locals.requestId,
    });
  });

  router.post('/refresh', async (req, res) => {
    const input = parseBody(refreshTokenSchema, req.body);
    const session = await options.service.refresh(input.refreshToken);
    res.status(200).json({
      data: session,
      requestId: res.locals.requestId,
    });
  });

  router.post('/logout', async (req, res) => {
    const input = parseBody(refreshTokenSchema, req.body);
    await options.service.logout(input.refreshToken);
    res.status(200).json({
      data: { loggedOut: true },
      requestId: res.locals.requestId,
    });
  });

  router.post('/logout-all', requireAuth, async (_req, res) => {
    const auth = res.locals.auth as AuthContext;
    await options.service.logoutAll(auth.userId);
    res.status(200).json({
      data: { loggedOutAll: true },
      requestId: res.locals.requestId,
    });
  });

  router.get('/me', requireAuth, async (_req, res) => {
    const auth = res.locals.auth as AuthContext;
    const user = await options.service.getCurrentUser(auth.userId);
    res.status(200).json({
      data: { user },
      requestId: res.locals.requestId,
    });
  });

  return router;
}
