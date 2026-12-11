import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createReviewService, type ReviewStore } from '../src/services/reviews';
import { signAccessToken } from '../src/services/tokens';
import type { CommunityReview } from '@annaconnect/shared';

const secret = 'community-review-test-secret-32-characters';
function setup(active = true) {
  let review: CommunityReview | null = null;
  const store: ReviewStore = {
    async list() {
      return {
        reviews: review ? [review] : [],
        total: review ? 1 : 0,
        averageRating: review?.rating ?? null,
      };
    },
    async findByUser() {
      return review;
    },
    async isActiveUser() {
      return active;
    },
    async save(_userId, input) {
      review = {
        id: review?.id ?? randomUUID(),
        author: 'Community Member',
        createdAt: new Date().toISOString(),
        ...input,
      };
      return review;
    },
  };
  const app = createApp({
    origin: 'http://localhost:3200',
    health: async () => ({
      status: 'ok',
      service: 'annaconnect-api',
      checks: { database: true, redis: true, storage: true },
    }),
    reviews: { service: createReviewService(store), jwtSecret: secret },
  });
  const token = signAccessToken(
    { sub: randomUUID(), roles: ['USER'] },
    secret,
    300,
  );
  return { app, token };
}
describe('community reviews', () => {
  it('allows anonymous reading but requires authentication for writing and personal reviews', async () => {
    const { app } = setup();
    const response = await request(app).get('/api/v1/reviews').expect(200);
    expect(response.body.data).toEqual({
      reviews: [],
      total: 0,
      averageRating: null,
    });
    await request(app)
      .post('/api/v1/reviews')
      .send({ rating: 5, comment: 'A welcoming community meal.' })
      .expect(401);
    await request(app).get('/api/v1/reviews/mine').expect(401);
  });
  it('updates the same review instead of adding duplicate ratings', async () => {
    const { app, token } = setup();
    const first = await request(app)
      .post('/api/v1/reviews')
      .auth(token, { type: 'bearer' })
      .send({ rating: 5, comment: 'A welcoming community meal.' })
      .expect(200);
    const updated = await request(app)
      .post('/api/v1/reviews')
      .auth(token, { type: 'bearer' })
      .send({ rating: 4, comment: 'Updated feedback about the community.' })
      .expect(200);
    expect(updated.body.data.review.id).toBe(first.body.data.review.id);
    const list = await request(app).get('/api/v1/reviews').expect(200);
    expect(list.body.data.total).toBe(1);
    expect(list.body.data.averageRating).toBe(4);
    const mine = await request(app)
      .get('/api/v1/reviews/mine')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(mine.body.data.review.comment).toBe(
      'Updated feedback about the community.',
    );
  });
  it('rejects invalid ratings, empty or oversized feedback, and supplied author identities', async () => {
    const { app, token } = setup();
    for (const body of [
      { rating: 0, comment: 'A welcoming community meal.' },
      { rating: 2.5, comment: 'A welcoming community meal.' },
      { rating: 6, comment: 'A welcoming community meal.' },
      { rating: 5, comment: '          ' },
      { rating: 5, comment: 'x'.repeat(1001) },
      {
        rating: 5,
        comment: 'A welcoming community meal.',
        author: 'Someone else',
      },
    ]) {
      await request(app)
        .post('/api/v1/reviews')
        .auth(token, { type: 'bearer' })
        .send(body)
        .expect(400);
    }
  });
  it('prevents suspended users with unexpired tokens from posting', async () => {
    const { app, token } = setup(false);
    await request(app)
      .post('/api/v1/reviews')
      .auth(token, { type: 'bearer' })
      .send({ rating: 5, comment: 'A welcoming community meal.' })
      .expect(403);
  });
});
