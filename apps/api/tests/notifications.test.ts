import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type {
  DeviceTokenRecord,
  NotificationPreference,
  NotificationRecord,
} from '@annaconnect/shared';
import { createApp } from '../src/app';
import type { EmailAdapter, EmailMessage } from '../src/services/email';
import { createNotificationService } from '../src/services/notifications';
import type {
  DeliveryTarget,
  NotificationStore,
} from '../src/services/notification-store';
import { signAccessToken } from '../src/services/tokens';

const JWT_SECRET = 'phase7-notifications-test-secret-key-32-chars';

function createMemoryNotificationHarness() {
  const user1Id = randomUUID();
  const user2Id = randomUUID();
  const orgUserId = randomUUID();
  const orgId = randomUUID();
  const eventId = randomUUID();

  const userEmails = new Map<string, string>([
    [user1Id, 'seeker1@example.com'],
    [user2Id, 'seeker2@example.com'],
    [orgUserId, 'organiser@example.com'],
  ]);

  const preferences = new Map<string, NotificationPreference>();
  const notifications: NotificationRecord[] = [];
  const devices: Array<DeviceTokenRecord & { userId: string }> = [];
  const sentEmails: EmailMessage[] = [];

  const emailAdapter: EmailAdapter = {
    async send(msg) {
      sentEmails.push(msg);
    },
  };

  function getOrInitPref(userId: string): NotificationPreference {
    const existing = preferences.get(userId);
    if (existing) return existing;
    const created: NotificationPreference = {
      inApp: true,
      email: false,
      nearbyEvents: false,
      availabilityChanges: true,
      city: null,
      updatedAt: new Date().toISOString(),
    };
    preferences.set(userId, created);
    return created;
  }

  const store: NotificationStore = {
    async listNotifications(userId, unreadOnly = false) {
      const owned = notifications
        .filter((n) => n.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const unreadCount = owned.filter((n) => n.readAt === null).length;
      return {
        notifications: unreadOnly
          ? owned.filter((n) => n.readAt === null)
          : owned,
        unreadCount,
      };
    },
    async markRead(notificationId, userId) {
      const item = notifications.find(
        (n) => n.id === notificationId && n.userId === userId,
      );
      if (!item) return null;
      item.readAt = item.readAt ?? new Date().toISOString();
      return item;
    },
    async markAllRead(userId) {
      let count = 0;
      const now = new Date().toISOString();
      for (const n of notifications) {
        if (n.userId === userId && n.readAt === null) {
          n.readAt = now;
          count += 1;
        }
      }
      return count;
    },
    async getOrCreatePreferences(userId) {
      return getOrInitPref(userId);
    },
    async updatePreferences(userId, input) {
      const current = getOrInitPref(userId);
      const updated: NotificationPreference = {
        inApp: input.inApp ?? current.inApp,
        email: input.email ?? current.email,
        nearbyEvents: input.nearbyEvents ?? current.nearbyEvents,
        availabilityChanges:
          input.availabilityChanges ?? current.availabilityChanges,
        city: input.city !== undefined ? input.city : current.city,
        updatedAt: new Date().toISOString(),
      };
      preferences.set(userId, updated);
      return updated;
    },
    async listDeviceTokens(userId) {
      return devices
        .filter((d) => d.userId === userId)
        .map(({ userId: _u, ...rest }) => {
          void _u;
          return rest;
        });
    },
    async upsertDeviceToken(userId, input) {
      const existing = devices.find((d) => d.token === input.token);
      if (existing) {
        existing.userId = userId;
        existing.platform = input.platform;
        return {
          id: existing.id,
          token: existing.token,
          platform: existing.platform,
          createdAt: existing.createdAt,
        };
      }
      const created = {
        id: randomUUID(),
        userId,
        token: input.token,
        platform: input.platform,
        createdAt: new Date().toISOString(),
      };
      devices.push(created);
      return {
        id: created.id,
        token: created.token,
        platform: created.platform,
        createdAt: created.createdAt,
      };
    },
    async deleteDeviceToken(id, userId) {
      const idx = devices.findIndex((d) => d.id === id && d.userId === userId);
      if (idx === -1) return false;
      devices.splice(idx, 1);
      return true;
    },
    async findNearbySubscriberIds(city) {
      const matched: string[] = [];
      for (const [uid, pref] of preferences.entries()) {
        if (
          pref.nearbyEvents &&
          pref.city &&
          pref.city.toLowerCase() === city.toLowerCase()
        ) {
          matched.push(uid);
        }
      }
      return matched;
    },
    async findFavouriteWatcherIds(_eventId, requireAvailabilityPref) {
      const ids = [user1Id, user2Id];
      return ids.filter((uid) => {
        const pref = getOrInitPref(uid);
        return !requireAvailabilityPref || pref.availabilityChanges;
      });
    },
    async findOrganiserUserId(targetOrgId) {
      return targetOrgId === orgId ? orgUserId : null;
    },
    async findDeliveryTargets(userIds): Promise<DeliveryTarget[]> {
      return userIds.map((uid) => {
        const pref = getOrInitPref(uid);
        return {
          userId: uid,
          email: userEmails.get(uid) ?? 'unknown@example.com',
          inApp: pref.inApp,
          emailEnabled: pref.email,
        };
      });
    },
    async createNotifications(items) {
      const now = new Date().toISOString();
      for (const item of items) {
        notifications.push({
          id: randomUUID(),
          userId: item.userId,
          eventId: item.eventId,
          type: item.type,
          title: item.title,
          body: item.body,
          readAt: null,
          createdAt: now,
        });
      }
    },
  };

  const service = createNotificationService({ store, email: emailAdapter });
  const app = createApp({
    origin: 'http://localhost:3200',
    health: async () => ({
      status: 'ok',
      service: 'annaconnect-api',
      checks: { database: true, redis: true, storage: true },
    }),
    notifications: { service, jwtSecret: JWT_SECRET },
  });

  return {
    app,
    service,
    eventId,
    orgId,
    sentEmails,
    user1Token: signAccessToken(
      { sub: user1Id, roles: ['USER'] },
      JWT_SECRET,
      900,
    ),
    user2Token: signAccessToken(
      { sub: user2Id, roles: ['USER'] },
      JWT_SECRET,
      900,
    ),
  };
}

describe('Phase 7 notifications, preferences, and email adapter', () => {
  it('manages notification preferences and device tokens with auth protection', async () => {
    const { app, user1Token } = createMemoryNotificationHarness();

    expect((await request(app).get('/api/v1/notifications')).status).toBe(401);

    const prefGet = await request(app)
      .get('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(prefGet.status).toBe(200);
    expect(prefGet.body.data.preferences.inApp).toBe(true);
    expect(prefGet.body.data.preferences.email).toBe(false);

    const prefPatch = await request(app)
      .patch('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({
        email: true,
        nearbyEvents: true,
        city: 'New Delhi',
      });
    expect(prefPatch.status).toBe(200);
    expect(prefPatch.body.data.preferences.email).toBe(true);
    expect(prefPatch.body.data.preferences.city).toBe('New Delhi');

    const devAdd = await request(app)
      .post('/api/v1/notifications/devices')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ token: 'push-token-browser-abcdef123456', platform: 'web' });
    expect(devAdd.status).toBe(201);
    const deviceId = devAdd.body.data.device.id as string;

    const devList = await request(app)
      .get('/api/v1/notifications/devices')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(devList.body.data.devices).toHaveLength(1);

    const devDel = await request(app)
      .delete(`/api/v1/notifications/devices/${deviceId}`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(devDel.status).toBe(200);
  });

  it('delivers in-app and email alerts per user preferences and enforces read ownership', async () => {
    const { app, service, eventId, sentEmails, user1Token, user2Token } =
      createMemoryNotificationHarness();

    // User 1 opts into nearby city emails; User 2 disables inApp notifications
    await request(app)
      .patch('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ nearbyEvents: true, email: true, city: 'New Delhi' });
    await request(app)
      .patch('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${user2Token}`)
      .send({ inApp: false, email: false });

    await service.notifyNearbyEvent({
      eventId,
      title: 'Evening Bhandara',
      city: 'new delhi',
    });
    await service.notifyAvailabilityChanged({
      eventId,
      title: 'Evening Bhandara',
      availability: 'LIMITED',
      remainingServings: 20,
    });

    // User 1 gets 2 in-app alerts and 2 emails; User 2 gets 0 because inApp=false & email=false
    const u1List = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(u1List.status).toBe(200);
    expect(u1List.body.data.notifications).toHaveLength(2);
    expect(u1List.body.data.unreadCount).toBe(2);
    expect(sentEmails).toHaveLength(2);
    expect(sentEmails[0]?.to).toBe('seeker1@example.com');

    const firstId = u1List.body.data.notifications[0].id as string;

    // User 2 cannot mark User 1's notification as read
    const crossRead = await request(app)
      .post(`/api/v1/notifications/${firstId}/read`)
      .set('Authorization', `Bearer ${user2Token}`);
    expect(crossRead.status).toBe(404);

    // User 1 marks one read, then marks all read
    const markOne = await request(app)
      .post(`/api/v1/notifications/${firstId}/read`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(markOne.status).toBe(200);
    expect(markOne.body.data.notification.readAt).toBeTruthy();

    const markAll = await request(app)
      .post('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(markAll.status).toBe(200);
    expect(markAll.body.data.markedCount).toBe(1);
  });
});
