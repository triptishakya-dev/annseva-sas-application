import { database } from '@annaconnect/database';
import type {
  DeviceTokenRecord,
  NotificationPreference,
  NotificationRecord,
  NotificationType,
  RegisterDeviceTokenInput,
  UpdateNotificationPreferenceInput,
} from '@annaconnect/shared';

export type DeliveryTarget = {
  userId: string;
  email: string;
  inApp: boolean;
  emailEnabled: boolean;
};

export interface NotificationStore {
  listNotifications(
    userId: string,
    unreadOnly?: boolean,
  ): Promise<{ notifications: NotificationRecord[]; unreadCount: number }>;
  markRead(
    notificationId: string,
    userId: string,
  ): Promise<NotificationRecord | null>;
  markAllRead(userId: string): Promise<number>;
  getOrCreatePreferences(userId: string): Promise<NotificationPreference>;
  updatePreferences(
    userId: string,
    input: UpdateNotificationPreferenceInput,
  ): Promise<NotificationPreference>;
  listDeviceTokens(userId: string): Promise<DeviceTokenRecord[]>;
  upsertDeviceToken(
    userId: string,
    input: RegisterDeviceTokenInput,
  ): Promise<DeviceTokenRecord>;
  deleteDeviceToken(id: string, userId: string): Promise<boolean>;
  findNearbySubscriberIds(city: string): Promise<string[]>;
  findFavouriteWatcherIds(
    eventId: string,
    requireAvailabilityPref: boolean,
  ): Promise<string[]>;
  findOrganiserUserId(organiserId: string): Promise<string | null>;
  findDeliveryTargets(userIds: string[]): Promise<DeliveryTarget[]>;
  createNotifications(
    items: {
      userId: string;
      eventId: string | null;
      type: NotificationType;
      title: string;
      body: string;
    }[],
  ): Promise<void>;
}

function mapNotification(row: {
  id: string;
  userId: string;
  eventId: string | null;
  type: NotificationType;
  title: string;
  body: string;
  readAt: Date | null;
  createdAt: Date;
}): NotificationRecord {
  return {
    id: row.id,
    userId: row.userId,
    eventId: row.eventId,
    type: row.type,
    title: row.title,
    body: row.body,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapPreference(row: {
  inApp: boolean;
  email: boolean;
  nearbyEvents: boolean;
  availabilityChanges: boolean;
  city: string | null;
  updatedAt: Date;
}): NotificationPreference {
  return {
    inApp: row.inApp,
    email: row.email,
    nearbyEvents: row.nearbyEvents,
    availabilityChanges: row.availabilityChanges,
    city: row.city,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Create a Prisma-backed NotificationStore for preferences, alerts, and delivery targets. */
export function createPrismaNotificationStore(): NotificationStore {
  return {
    async listNotifications(userId, unreadOnly = false) {
      const [rows, unreadCount] = await Promise.all([
        database.notification.findMany({
          where: {
            userId,
            ...(unreadOnly ? { readAt: null } : {}),
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        database.notification.count({
          where: { userId, readAt: null },
        }),
      ]);
      return {
        notifications: rows.map(mapNotification),
        unreadCount,
      };
    },

    async markRead(notificationId, userId) {
      const existing = await database.notification.findFirst({
        where: { id: notificationId, userId },
      });
      if (!existing) return null;
      const updated = existing.readAt
        ? existing
        : await database.notification.update({
            where: { id: existing.id },
            data: { readAt: new Date() },
          });
      return mapNotification(updated);
    },

    async markAllRead(userId) {
      const res = await database.notification.updateMany({
        where: { userId, readAt: null },
        data: { readAt: new Date() },
      });
      return res.count;
    },

    async getOrCreatePreferences(userId) {
      const row = await database.notificationPreference.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });
      return mapPreference(row);
    },

    async updatePreferences(userId, input) {
      const row = await database.notificationPreference.upsert({
        where: { userId },
        create: {
          userId,
          ...(input.inApp !== undefined ? { inApp: input.inApp } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.nearbyEvents !== undefined
            ? { nearbyEvents: input.nearbyEvents }
            : {}),
          ...(input.availabilityChanges !== undefined
            ? { availabilityChanges: input.availabilityChanges }
            : {}),
          ...(input.city !== undefined ? { city: input.city } : {}),
        },
        update: {
          ...(input.inApp !== undefined ? { inApp: input.inApp } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.nearbyEvents !== undefined
            ? { nearbyEvents: input.nearbyEvents }
            : {}),
          ...(input.availabilityChanges !== undefined
            ? { availabilityChanges: input.availabilityChanges }
            : {}),
          ...(input.city !== undefined ? { city: input.city } : {}),
        },
      });
      return mapPreference(row);
    },

    async listDeviceTokens(userId) {
      const rows = await database.deviceToken.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map((r) => ({
        id: r.id,
        token: r.token,
        platform: r.platform,
        createdAt: r.createdAt.toISOString(),
      }));
    },

    async upsertDeviceToken(userId, input) {
      const row = await database.deviceToken.upsert({
        where: { token: input.token },
        create: { userId, token: input.token, platform: input.platform },
        update: { userId, platform: input.platform },
      });
      return {
        id: row.id,
        token: row.token,
        platform: row.platform,
        createdAt: row.createdAt.toISOString(),
      };
    },

    async deleteDeviceToken(id, userId) {
      const res = await database.deviceToken.deleteMany({
        where: { id, userId },
      });
      return res.count > 0;
    },

    async findNearbySubscriberIds(city) {
      const rows = await database.notificationPreference.findMany({
        where: {
          nearbyEvents: true,
          city: { equals: city, mode: 'insensitive' },
          user: { status: 'ACTIVE' },
        },
        select: { userId: true },
      });
      return rows.map((r) => r.userId);
    },

    async findFavouriteWatcherIds(eventId, requireAvailabilityPref) {
      const rows = await database.eventFavourite.findMany({
        where: {
          eventId,
          user: {
            status: 'ACTIVE',
            ...(requireAvailabilityPref
              ? { preferences: { is: { availabilityChanges: true } } }
              : {}),
          },
        },
        select: { userId: true },
      });
      return rows.map((r) => r.userId);
    },

    async findOrganiserUserId(organiserId) {
      const row = await database.organiserProfile.findUnique({
        where: { id: organiserId },
        select: { userId: true },
      });
      return row?.userId ?? null;
    },

    async findDeliveryTargets(userIds) {
      if (userIds.length === 0) return [];
      const rows = await database.user.findMany({
        where: { id: { in: userIds }, status: 'ACTIVE' },
        select: {
          id: true,
          email: true,
          preferences: {
            select: { inApp: true, email: true },
          },
        },
      });
      return rows.map((u) => ({
        userId: u.id,
        email: u.email,
        inApp: u.preferences?.inApp ?? true,
        emailEnabled: u.preferences?.email ?? false,
      }));
    },

    async createNotifications(items) {
      if (items.length === 0) return;
      await database.notification.createMany({
        data: items.map((item) => ({
          userId: item.userId,
          eventId: item.eventId,
          type: item.type,
          title: item.title,
          body: item.body,
        })),
      });
    },
  };
}
