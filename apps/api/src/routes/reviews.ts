import { Router } from 'express';
import { communityReviewInputSchema } from '@annaconnect/shared';
import { authenticate, type AuthContext } from '../middleware/auth';
import { AppError } from '../errors';
import type { ReviewService } from '../services/reviews';

export function createReviewsRouter(options: {
  service: ReviewService;
  jwtSecret: string;
}) {
  const router = Router();
  router.get('/', async (_req, res) => {
    res.json({
      data: await options.service.list(),
      requestId: res.locals.requestId,
    });
  });
  router.get('/mine', authenticate(options.jwtSecret), async (_req, res) => {
    const auth = res.locals.auth as AuthContext;
    res.json({
      data: { review: await options.service.mine(auth.userId) },
      requestId: res.locals.requestId,
    });
  });
  router.post('/', authenticate(options.jwtSecret), async (req, res) => {
    const parsed = communityReviewInputSchema.safeParse(req.body);
    if (!parsed.success)
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid review.',
      );
    const auth = res.locals.auth as AuthContext;
    const review = await options.service.save(auth.userId, parsed.data);
    res.json({ data: { review }, requestId: res.locals.requestId });
  });
  return router;
}
