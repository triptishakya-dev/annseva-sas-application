import { randomUUID } from 'node:crypto';
import type {
  AuthSession,
  AuthUser,
  LoginInput,
  RegisterInput,
} from '@annaconnect/shared';
import type { AuthStore, StoredUserRecord } from './auth-store';
import { hashPassword, verifyPassword } from './password';
import {
  generateRefreshToken,
  hashRefreshToken,
  signAccessToken,
} from './tokens';

export class AuthError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

function toPublicUser(user: StoredUserRecord): AuthUser {
  const { passwordHash: _ignored, ...publicUser } = user;
  void _ignored;
  return publicUser;
}

export type AuthService = ReturnType<typeof createAuthService>;

/** Create authentication and refresh-token rotation service. */
export function createAuthService(options: {
  store: AuthStore;
  jwtSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
}) {
  const refreshTtlMs = options.refreshTokenTtlDays * 24 * 60 * 60 * 1000;

  function buildSession(
    user: AuthUser,
    refreshToken: string,
  ): AuthSession {
    const accessToken = signAccessToken(
      { sub: user.id, roles: user.roles },
      options.jwtSecret,
      options.accessTokenTtlSeconds,
    );
    return {
      user,
      accessToken,
      refreshToken,
      expiresIn: options.accessTokenTtlSeconds,
    };
  }

  async function register(input: RegisterInput): Promise<AuthSession> {
    const existing = await options.store.findUserByEmail(input.email);
    if (existing) {
      throw new AuthError(
        409,
        'EMAIL_TAKEN',
        'An account with this email already exists.',
      );
    }

    const passwordHash = await hashPassword(input.password);
    const refreshToken = generateRefreshToken();
    const familyId = randomUUID();
    const refreshExpiresAt = new Date(Date.now() + refreshTtlMs);

    const user = await options.store.createUserWithSession({
      email: input.email,
      passwordHash,
      displayName: input.displayName,
      phone: input.phone,
      city: input.city,
      role: input.role,
      organisationName: input.organisationName,
      organisationDescription: input.organisationDescription,
      refreshTokenHash: hashRefreshToken(refreshToken),
      familyId,
      refreshExpiresAt,
    });

    return buildSession(user, refreshToken);
  }

  async function login(input: LoginInput): Promise<AuthSession> {
    const record = await options.store.findUserByEmail(input.email);
    const valid = record
      ? await verifyPassword(input.password, record.passwordHash)
      : false;

    if (!record || !valid) {
      throw new AuthError(
        401,
        'INVALID_CREDENTIALS',
        'Invalid email or password.',
      );
    }

    if (record.status === 'SUSPENDED') {
      throw new AuthError(
        403,
        'ACCOUNT_SUSPENDED',
        'This account has been suspended.',
      );
    }

    const refreshToken = generateRefreshToken();
    const familyId = randomUUID();
    await options.store.createRefreshToken({
      userId: record.id,
      tokenHash: hashRefreshToken(refreshToken),
      familyId,
      expiresAt: new Date(Date.now() + refreshTtlMs),
    });

    return buildSession(toPublicUser(record), refreshToken);
  }

  async function refresh(refreshToken: string): Promise<AuthSession> {
    const tokenHash = hashRefreshToken(refreshToken);
    const stored = await options.store.findRefreshTokenByHash(tokenHash);
    if (!stored) {
      throw new AuthError(
        401,
        'INVALID_REFRESH_TOKEN',
        'Invalid or expired refresh token.',
      );
    }

    // Reuse detection: any presentation of an already-revoked token invalidates its entire family.
    if (stored.revokedAt !== null) {
      await options.store.revokeRefreshTokenFamily(stored.familyId);
      throw new AuthError(
        401,
        'REFRESH_TOKEN_REUSED',
        'Session revoked due to token reuse. Please sign in again.',
      );
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      await options.store.revokeRefreshTokenByHash(tokenHash);
      throw new AuthError(
        401,
        'REFRESH_TOKEN_EXPIRED',
        'Session expired. Please sign in again.',
      );
    }

    const user = await options.store.findUserById(stored.userId);
    if (!user) {
      await options.store.revokeRefreshTokenFamily(stored.familyId);
      throw new AuthError(401, 'INVALID_REFRESH_TOKEN', 'Account not found.');
    }

    if (user.status === 'SUSPENDED') {
      await options.store.revokeRefreshTokenFamily(stored.familyId);
      throw new AuthError(
        403,
        'ACCOUNT_SUSPENDED',
        'This account has been suspended.',
      );
    }

    const nextRefreshToken = generateRefreshToken();
    await options.store.rotateRefreshToken({
      currentTokenId: stored.id,
      userId: user.id,
      newTokenHash: hashRefreshToken(nextRefreshToken),
      familyId: stored.familyId,
      expiresAt: new Date(Date.now() + refreshTtlMs),
    });

    return buildSession(toPublicUser(user), nextRefreshToken);
  }

  async function logout(refreshToken: string): Promise<void> {
    await options.store.revokeRefreshTokenByHash(
      hashRefreshToken(refreshToken),
    );
  }

  async function logoutAll(userId: string): Promise<void> {
    await options.store.revokeAllUserRefreshTokens(userId);
  }

  async function getCurrentUser(userId: string): Promise<AuthUser> {
    const record = await options.store.findUserById(userId);
    if (!record) {
      throw new AuthError(401, 'UNAUTHORIZED', 'Authentication required.');
    }
    if (record.status === 'SUSPENDED') {
      throw new AuthError(
        403,
        'ACCOUNT_SUSPENDED',
        'This account has been suspended.',
      );
    }
    return toPublicUser(record);
  }

  return {
    register,
    login,
    refresh,
    logout,
    logoutAll,
    getCurrentUser,
  };
}
