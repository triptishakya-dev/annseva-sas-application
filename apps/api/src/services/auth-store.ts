import { database } from '@annaconnect/database';
import type { AuthUser, RoleName } from '@annaconnect/shared';

export type StoredUserRecord = AuthUser & {
  passwordHash: string | null;
};

export type StoredRefreshToken = {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
};

export type CreateUserSessionInput = {
  email: string;
  passwordHash: string;
  displayName: string;
  phone?: string;
  city?: string;
  role: 'USER' | 'ORGANISER';
  organisationName?: string;
  organisationDescription?: string;
  refreshTokenHash: string;
  familyId: string;
  refreshExpiresAt: Date;
};

export interface AuthStore {
  findUserByEmail(email: string): Promise<StoredUserRecord | null>;
  findUserById(userId: string): Promise<StoredUserRecord | null>;
  createUserWithSession(input: CreateUserSessionInput): Promise<AuthUser>;
  createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  }): Promise<void>;
  findRefreshTokenByHash(tokenHash: string): Promise<StoredRefreshToken | null>;
  rotateRefreshToken(input: {
    currentTokenId: string;
    userId: string;
    newTokenHash: string;
    familyId: string;
    expiresAt: Date;
  }): Promise<void>;
  revokeRefreshTokenByHash(tokenHash: string): Promise<void>;
  revokeRefreshTokenFamily(familyId: string): Promise<void>;
  revokeAllUserRefreshTokens(userId: string): Promise<void>;
}

const userAuthInclude = {
  profile: true,
  organiser: true,
  roles: { include: { role: true } },
} as const;

function mapUserRecord(row: {
  id: string;
  email: string;
  passwordHash: string | null;
  status: 'ACTIVE' | 'SUSPENDED';
  emailVerifiedAt: Date | null;
  roles: { role: { name: RoleName } }[];
  profile: {
    displayName: string;
    phone: string | null;
    city: string | null;
  } | null;
  organiser: {
    id: string;
    organisationName: string;
    verifiedAt: Date | null;
  } | null;
}): StoredUserRecord {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.passwordHash,
    status: row.status,
    emailVerifiedAt: row.emailVerifiedAt
      ? row.emailVerifiedAt.toISOString()
      : null,
    roles: row.roles.map((r) => r.role.name),
    profile: row.profile
      ? {
          displayName: row.profile.displayName,
          phone: row.profile.phone,
          city: row.profile.city,
        }
      : null,
    organiser: row.organiser
      ? {
          id: row.organiser.id,
          organisationName: row.organiser.organisationName,
          verifiedAt: row.organiser.verifiedAt
            ? row.organiser.verifiedAt.toISOString()
            : null,
        }
      : null,
  };
}

/** Create a Prisma-backed AuthStore for production/runtime use. */
export function createPrismaAuthStore(): AuthStore {
  return {
    async findUserByEmail(email) {
      const row = await database.user.findUnique({
        where: { email },
        include: userAuthInclude,
      });
      return row ? mapUserRecord(row) : null;
    },

    async findUserById(userId) {
      const row = await database.user.findUnique({
        where: { id: userId },
        include: userAuthInclude,
      });
      return row ? mapUserRecord(row) : null;
    },

    async createUserWithSession(input) {
      const roleNames: RoleName[] =
        input.role === 'ORGANISER' ? ['USER', 'ORGANISER'] : ['USER'];
      const created = await database.$transaction(async (tx) => {
        const roles = await Promise.all(
          roleNames.map((name) =>
            tx.role.upsert({
              where: { name },
              create: { name },
              update: {},
            }),
          ),
        );

        const user = await tx.user.create({
          data: {
            email: input.email,
            passwordHash: input.passwordHash,
            profile: {
              create: {
                displayName: input.displayName,
                phone: input.phone ?? null,
                city: input.city ?? null,
              },
            },
            preferences: { create: {} },
            roles: {
              create: roles.map((r) => ({ roleId: r.id })),
            },
            ...(input.role === 'ORGANISER' && input.organisationName
              ? {
                  organiser: {
                    create: {
                      organisationName: input.organisationName,
                      description: input.organisationDescription ?? null,
                    },
                  },
                }
              : {}),
            refreshTokens: {
              create: {
                tokenHash: input.refreshTokenHash,
                familyId: input.familyId,
                expiresAt: input.refreshExpiresAt,
              },
            },
          },
          include: userAuthInclude,
        });

        return mapUserRecord(user);
      });

      const { passwordHash: _ignored, ...publicUser } = created;
      void _ignored;
      return publicUser;
    },

    async createRefreshToken(input) {
      await database.refreshToken.create({
        data: {
          userId: input.userId,
          tokenHash: input.tokenHash,
          familyId: input.familyId,
          expiresAt: input.expiresAt,
        },
      });
    },

    async findRefreshTokenByHash(tokenHash) {
      return database.refreshToken.findUnique({
        where: { tokenHash },
      });
    },

    async rotateRefreshToken(input) {
      const now = new Date();
      await database.$transaction([
        database.refreshToken.update({
          where: { id: input.currentTokenId },
          data: { revokedAt: now },
        }),
        database.refreshToken.create({
          data: {
            userId: input.userId,
            tokenHash: input.newTokenHash,
            familyId: input.familyId,
            expiresAt: input.expiresAt,
          },
        }),
      ]);
    },

    async revokeRefreshTokenByHash(tokenHash) {
      await database.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },

    async revokeRefreshTokenFamily(familyId) {
      await database.refreshToken.updateMany({
        where: { familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },

    async revokeAllUserRefreshTokens(userId) {
      await database.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },
  };
}
