import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { MAX_EVENT_IMAGE_BYTES } from '@annaconnect/shared';
import { createApp } from '../src/app';
import { createAuthService } from '../src/services/auth';
import type {
  AuthStore,
  StoredRefreshToken,
  StoredUserRecord,
} from '../src/services/auth-store';
import { createEventService } from '../src/services/events';
import type { EventStore } from '../src/services/event-store';
import type { StorageService } from '../src/services/storage';
import { signAccessToken } from '../src/services/tokens';

const JWT_SECRET = 'phase8-security-verification-secret-key-32-chars';

function createSecurityHarness(rateLimitMax = 5) {
  const users = new Map<string, StoredUserRecord>();
  const tokens = new Map<string, StoredRefreshToken>();
  const org1UserId = randomUUID();
  const org1Id = randomUUID();
  const org2UserId = randomUUID();
  const org2Id = randomUUID();

  const authStore: AuthStore = {
    async findUserByEmail(email) {
      for (const u of users.values()) if (u.email === email) return u;
      return null;
    },
    async findUserById(id) {
      return users.get(id) ?? null;
    },
    async createUserWithSession(input) {
      const id = randomUUID();
      const rec: StoredUserRecord = {
        id,
        email: input.email,
        passwordHash: input.passwordHash,
        status: 'ACTIVE',
        emailVerifiedAt: null,
        roles: input.role === 'ORGANISER' ? ['USER', 'ORGANISER'] : ['USER'],
        profile: {
          displayName: input.displayName,
          phone: input.phone ?? null,
          city: input.city ?? null,
        },
        organiser: null,
      };
      users.set(id, rec);
      tokens.set(input.refreshTokenHash, {
        id: randomUUID(),
        userId: id,
        tokenHash: input.refreshTokenHash,
        familyId: input.familyId,
        expiresAt: input.refreshExpiresAt,
        revokedAt: null,
      });
      const { passwordHash: _p, ...pub } = rec;
      void _p;
      return pub;
    },
    async createRefreshToken(input) {
      tokens.set(input.tokenHash, {
        id: randomUUID(),
        userId: input.userId,
        tokenHash: input.tokenHash,
        familyId: input.familyId,
        expiresAt: input.expiresAt,
        revokedAt: null,
      });
    },
    async findRefreshTokenByHash(hash) {
      return tokens.get(hash) ?? null;
    },
    async rotateRefreshToken(input) {
      for (const t of tokens.values()) {
        if (t.id === input.currentTokenId) t.revokedAt = new Date();
      }
      tokens.set(input.newTokenHash, {
        id: randomUUID(),
        userId: input.userId,
        tokenHash: input.newTokenHash,
        familyId: input.familyId,
        expiresAt: input.expiresAt,
        revokedAt: null,
      });
    },
    async revokeRefreshTokenByHash(hash) {
      const t = tokens.get(hash);
      if (t) t.revokedAt = new Date();
    },
    async revokeRefreshTokenFamily(familyId) {
      for (const t of tokens.values()) {
        if (t.familyId === familyId && !t.revokedAt) t.revokedAt = new Date();
      }
    },
    async revokeAllUserRefreshTokens(userId) {
      for (const t of tokens.values()) {
        if (t.userId === userId && !t.revokedAt) t.revokedAt = new Date();
      }
    },
  };

  const category = { id: randomUUID(), slug: 'bhandara', name: 'Bhandara' };
  const eventsMap = new Map<string, Awaited<ReturnType<EventStore['createEvent']>>>();

  const eventStore: EventStore = {
    async listCategories() {
      return [category];
    },
    async findCategoryBySlug(slug) {
      return slug === 'bhandara' ? category : null;
    },
    async findOrganiserByUserId(userId) {
      if (userId === org1UserId) {
        return {
          id: org1Id,
          userId: org1UserId,
          organisationName: 'Org One',
          verifiedAt: null,
        };
      }
      if (userId === org2UserId) {
        return {
          id: org2Id,
          userId: org2UserId,
          organisationName: 'Org Two',
          verifiedAt: null,
        };
      }
      return null;
    },
    async createEvent(input) {
      const id = randomUUID();
      const now = new Date().toISOString();
      const rec = {
        id,
        organiserId: input.organiserId,
        organiserUserId: input.organiserId === org1Id ? org1UserId : org2UserId,
        organiserName: input.organiserId === org1Id ? 'Org One' : 'Org Two',
        organiserVerified: false,
        category,
        title: input.title,
        description: input.description,
        address: input.address,
        city: input.city,
        state: input.state,
        postalCode: input.postalCode,
        latitude: input.latitude,
        longitude: input.longitude,
        startsAt: input.startsAt.toISOString(),
        endsAt: input.endsAt.toISOString(),
        timezone: input.timezone,
        diet: input.diet,
        estimatedServings: input.estimatedServings,
        remainingServings: input.remainingServings,
        availability: input.availability,
        availabilityUpdatedAt: input.availabilityUpdatedAt.toISOString(),
        status: input.status,
        verificationStatus: 'PENDING' as const,
        contactPhone: input.contactPhone,
        isDemo: false,
        foodItems: input.foodItems.map((fi) => ({
          id: randomUUID(),
          name: fi.name,
          diet: fi.diet,
          notes: fi.notes ?? null,
        })),
        images: [],
        createdAt: now,
        updatedAt: now,
      };
      eventsMap.set(id, rec);
      return rec;
    },
    async findEventById(id) {
      return eventsMap.get(id) ?? null;
    },
    async listEventsByOrganiserUserId(userId) {
      return [...eventsMap.values()].filter((e) => e.organiserUserId === userId);
    },
    async discoverEvents() {
      return [];
    },
    async getFavouriteStatus() {
      return { isFavourited: false, favouriteCount: 0 };
    },
    async addFavourite() {
      return 1;
    },
    async removeFavourite() {
      return 0;
    },
    async listFavouriteEvents() {
      return [];
    },
    async recordEventView() {},
    async updateAvailability() {
      return null;
    },
    async findRecentVisitorReport() {
      return null;
    },
    async createVisitorReport() {
      throw new Error('unused');
    },
    async listAvailabilityFeed() {
      return { updates: [], visitorReports: [] };
    },
    async updateEvent() {
      return null;
    },
    async updateEventStatus() {
      return null;
    },
    async addEventImage() {
      throw new Error('unused');
    },
    async findEventImage() {
      return null;
    },
    async deleteEventImage() {
      return null;
    },
  };

  const storage: StorageService = {
    async putObject() {},
    async getObject() {
      return null;
    },
    async deleteObject() {},
  };

  const authService = createAuthService({
    store: authStore,
    jwtSecret: JWT_SECRET,
    accessTokenTtlSeconds: 900,
    refreshTokenTtlDays: 30,
  });
  const eventService = createEventService({ store: eventStore, storage });

  const app = createApp({
    origin: 'http://localhost:3200',
    health: async () => ({
      status: 'ok',
      service: 'annaconnect-api',
      checks: { database: true, redis: true, storage: true },
    }),
    auth: { service: authService, jwtSecret: JWT_SECRET, rateLimitMax },
    events: { service: eventService, jwtSecret: JWT_SECRET },
  });

  return {
    app,
    users,
    org1Token: signAccessToken(
      { sub: org1UserId, roles: ['USER', 'ORGANISER'] },
      JWT_SECRET,
      900,
    ),
    org2Token: signAccessToken(
      { sub: org2UserId, roles: ['USER', 'ORGANISER'] },
      JWT_SECRET,
      900,
    ),
  };
}

describe('Phase 8 API security boundaries', () => {
  it('enforces CORS origin allowlist, security headers, payload caps, and UUID validation', async () => {
    const { app, org1Token } = createSecurityHarness();

    const allowedCors = await request(app)
      .get('/api/v1/health/live')
      .set('Origin', 'http://localhost:3200');
    expect(allowedCors.headers['access-control-allow-origin']).toBe(
      'http://localhost:3200',
    );
    expect(allowedCors.headers['x-powered-by']).toBeUndefined();
    expect(allowedCors.headers['x-content-type-options']).toBe('nosniff');

    const evilCors = await request(app)
      .get('/api/v1/health/live')
      .set('Origin', 'https://attacker.example');
    expect(evilCors.headers['access-control-allow-origin']).toBeUndefined();

    // JSON > 64kb rejected with 413
    const oversizedJson = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${org1Token}`)
      .send({ title: 'x'.repeat(70_000) });
    expect(oversizedJson.status).toBe(413);

    // Invalid UUID returns structured 400 without internal errors
    const invalidId = await request(app).get('/api/v1/events/not-a-uuid');
    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalidId.body).not.toHaveProperty('stack');
  });

  it('rejects tampered JWTs, suspended accounts, and rate-limits auth bursts', async () => {
    const { app, users } = createSecurityHarness(4);

    // Register user then suspend account
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'suspended@example.com',
      password: 'strong-password-123',
      displayName: 'Test User',
    });
    expect(reg.status).toBe(201);
    const userId = reg.body.data.user.id as string;
    const refreshToken = reg.body.data.refreshToken as string;
    users.get(userId)!.status = 'SUSPENDED';

    const suspendedLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'suspended@example.com',
      password: 'strong-password-123',
    });
    expect(suspendedLogin.status).toBe(403);
    expect(suspendedLogin.body.error.code).toBe('ACCOUNT_SUSPENDED');

    const suspendedRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken });
    expect(suspendedRefresh.status).toBe(403);

    // Tampered token rejected (4th auth request)
    const badJwt = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badJwt.status).toBe(401);

    // 5th auth request hits rate limit (limit = 4)
    const limited = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'wrong' });
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });

  it('blocks SVG/HTML spoofed image uploads, oversized images, and cross-organiser IDOR', async () => {
    const { app, org1Token, org2Token } = createSecurityHarness();

    const created = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${org1Token}`)
      .send({
        title: 'Security Test Bhandara',
        description: 'Testing upload magic bytes and IDOR boundaries.',
        categorySlug: 'bhandara',
        address: '10 Temple Road',
        city: 'New Delhi',
        state: 'Delhi',
        postalCode: '110001',
        latitude: 28.6139,
        longitude: 77.209,
        startsAt: '2026-12-28T06:00:00.000Z',
        endsAt: '2026-12-28T10:00:00.000Z',
        estimatedServings: 100,
        foodItems: [{ name: 'Khichdi', diet: 'VEGETARIAN' }],
      });
    expect(created.status).toBe(201);
    const eventId = created.body.data.event.id as string;

    // Cross-organiser IDOR blocked
    const idorUpload = await request(app)
      .post(`/api/v1/events/${eventId}/images`)
      .set('Authorization', `Bearer ${org2Token}`)
      .set('Content-Type', 'image/png')
      .send(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]));
    expect(idorUpload.status).toBe(403);

    // XSS SVG payload disguised as image/jpeg rejected
    const svgSpoof = await request(app)
      .post(`/api/v1/events/${eventId}/images`)
      .set('Authorization', `Bearer ${org1Token}`)
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from('<svg onload="alert(1)"></svg>'));
    expect(svgSpoof.status).toBe(400);
    expect(svgSpoof.body.error.code).toBe('INVALID_IMAGE');

    // Empty upload rejected
    const emptyUpload = await request(app)
      .post(`/api/v1/events/${eventId}/images`)
      .set('Authorization', `Bearer ${org1Token}`)
      .set('Content-Type', 'image/png')
      .send(Buffer.alloc(0));
    expect(emptyUpload.status).toBe(400);

    // > 5MB upload rejected with 413
    const hugeUpload = await request(app)
      .post(`/api/v1/events/${eventId}/images`)
      .set('Authorization', `Bearer ${org1Token}`)
      .set('Content-Type', 'image/png')
      .send(Buffer.alloc(MAX_EVENT_IMAGE_BYTES + 1024, 0x41));
    expect(hugeUpload.status).toBe(413);
  });
});
