import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { authenticate, requireRoles } from '../src/middleware/auth';
import { createAuthService } from '../src/services/auth';
import type {
  AuthStore,
  StoredRefreshToken,
  StoredUserRecord,
} from '../src/services/auth-store';
import { signAccessToken } from '../src/services/tokens';

function createMemoryAuthStore(): AuthStore {
  const users = new Map<string, StoredUserRecord>();
  const tokens = new Map<string, StoredRefreshToken>();

  return {
    async findUserByEmail(email) {
      for (const user of users.values()) {
        if (user.email === email) return user;
      }
      return null;
    },
    async findUserById(userId) {
      return users.get(userId) ?? null;
    },
    async createUserWithSession(input) {
      const id = randomUUID();
      const roles =
        input.role === 'ORGANISER'
          ? (['USER', 'ORGANISER'] as const)
          : (['USER'] as const);
      const record: StoredUserRecord = {
        id,
        email: input.email,
        passwordHash: input.passwordHash,
        status: 'ACTIVE',
        emailVerifiedAt: null,
        roles: [...roles],
        profile: {
          displayName: input.displayName,
          phone: input.phone ?? null,
          city: input.city ?? null,
        },
        organiser:
          input.role === 'ORGANISER' && input.organisationName
            ? {
                id: randomUUID(),
                organisationName: input.organisationName,
                verifiedAt: null,
              }
            : null,
      };
      users.set(id, record);
      tokens.set(input.refreshTokenHash, {
        id: randomUUID(),
        userId: id,
        tokenHash: input.refreshTokenHash,
        familyId: input.familyId,
        expiresAt: input.refreshExpiresAt,
        revokedAt: null,
      });
      const { passwordHash: _ignored, ...publicUser } = record;
      void _ignored;
      return publicUser;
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
    async findRefreshTokenByHash(tokenHash) {
      return tokens.get(tokenHash) ?? null;
    },
    async rotateRefreshToken(input) {
      const now = new Date();
      for (const token of tokens.values()) {
        if (token.id === input.currentTokenId) {
          token.revokedAt = now;
        }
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
    async revokeRefreshTokenByHash(tokenHash) {
      const token = tokens.get(tokenHash);
      if (token && token.revokedAt === null) {
        token.revokedAt = new Date();
      }
    },
    async revokeRefreshTokenFamily(familyId) {
      const now = new Date();
      for (const token of tokens.values()) {
        if (token.familyId === familyId && token.revokedAt === null) {
          token.revokedAt = now;
        }
      }
    },
    async revokeAllUserRefreshTokens(userId) {
      const now = new Date();
      for (const token of tokens.values()) {
        if (token.userId === userId && token.revokedAt === null) {
          token.revokedAt = now;
        }
      }
    },
  };
}

const JWT_SECRET = 'test-secret-with-at-least-32-characters-12345';

function setupTestApp() {
  const store = createMemoryAuthStore();
  const service = createAuthService({
    store,
    jwtSecret: JWT_SECRET,
    accessTokenTtlSeconds: 900,
    refreshTokenTtlDays: 30,
  });
  const app = createApp({
    origin: 'http://localhost:3200',
    health: async () => ({
      status: 'ok',
      service: 'annaconnect-api',
      checks: { database: true, redis: true, storage: true },
    }),
    auth: { service, jwtSecret: JWT_SECRET, rateLimitMax: 200 },
  });
  return { app, store, service };
}

describe('Phase 2 authentication and RBAC', () => {
  it('registers a user, prevents duplicate email, and fetches /me', async () => {
    const { app } = setupTestApp();
    const registerRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'Asha@Example.com',
        password: 'password-1234',
        displayName: 'Asha',
      });
    expect(registerRes.status).toBe(201);
    expect(registerRes.body.data.user.email).toBe('asha@example.com');
    expect(registerRes.body.data.user.roles).toEqual(['USER']);
    expect(registerRes.body.data.accessToken).toBeTruthy();
    expect(registerRes.body.data.refreshToken).toBeTruthy();

    const dupRes = await request(app).post('/api/v1/auth/register').send({
      email: 'asha@example.com',
      password: 'password-1234',
      displayName: 'Duplicate',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('EMAIL_TAKEN');

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${registerRes.body.data.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('asha@example.com');
  });

  it('rejects self-registration as ADMIN and requires organisationName for ORGANISER', async () => {
    const { app } = setupTestApp();
    const adminRes = await request(app).post('/api/v1/auth/register').send({
      email: 'admin@example.com',
      password: 'password-1234',
      displayName: 'Admin',
      role: 'ADMIN',
    });
    expect(adminRes.status).toBe(400);

    const orgRes = await request(app).post('/api/v1/auth/register').send({
      email: 'org@example.com',
      password: 'password-1234',
      displayName: 'Seva Lead',
      role: 'ORGANISER',
      organisationName: 'Seva Rasoi',
    });
    expect(orgRes.status).toBe(201);
    expect(orgRes.body.data.user.roles).toEqual(['USER', 'ORGANISER']);
    expect(orgRes.body.data.user.organiser.organisationName).toBe('Seva Rasoi');
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const { app } = setupTestApp();
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'rotate@example.com',
      password: 'password-1234',
      displayName: 'Rotator',
    });
    const firstRefresh = reg.body.data.refreshToken as string;

    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(refreshed.status).toBe(200);
    const secondRefresh = refreshed.body.data.refreshToken as string;
    expect(secondRefresh).not.toBe(firstRefresh);

    // Presenting the old token triggers reuse detection and kills the family.
    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    const secondAfterReuse = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: secondRefresh });
    expect(secondAfterReuse.status).toBe(401);
  });

  it('logs in, logs out, and revokes all sessions on logout-all', async () => {
    const { app } = setupTestApp();
    await request(app).post('/api/v1/auth/register').send({
      email: 'login@example.com',
      password: 'password-1234',
      displayName: 'Login User',
    });

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'login@example.com',
      password: 'wrong-password',
    });
    expect(badLogin.status).toBe(401);

    const login1 = await request(app).post('/api/v1/auth/login').send({
      email: 'login@example.com',
      password: 'password-1234',
    });
    const login2 = await request(app).post('/api/v1/auth/login').send({
      email: 'login@example.com',
      password: 'password-1234',
    });
    expect(login1.status).toBe(200);
    expect(login2.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: login1.body.data.refreshToken });
    expect(logoutRes.status).toBe(200);

    const logoutAllRes = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${login2.body.data.accessToken}`);
    expect(logoutAllRes.status).toBe(200);

    const refreshAfterAll = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login2.body.data.refreshToken });
    expect(refreshAfterAll.status).toBe(401);
  });

  it('enforces RBAC role checks via authenticate and requireRoles middleware', async () => {
    const express = (await import('express')).default;
    const rbacApp = express();
    rbacApp.get(
      '/admin-only',
      authenticate(JWT_SECRET),
      requireRoles('ADMIN'),
      (_req, res) => {
        res.json({ ok: true });
      },
    );

    const userToken = signAccessToken(
      { sub: randomUUID(), roles: ['USER'] },
      JWT_SECRET,
      300,
    );
    const adminToken = signAccessToken(
      { sub: randomUUID(), roles: ['ADMIN'] },
      JWT_SECRET,
      300,
    );

    expect((await request(rbacApp).get('/admin-only')).status).toBe(401);
    expect(
      (
        await request(rbacApp)
          .get('/admin-only')
          .set('Authorization', `Bearer ${userToken}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(rbacApp)
          .get('/admin-only')
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(200);
  });
});
