import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { describe, expect, it } from 'vitest';
import {
  AVAILABILITY_SOCKET_EVENTS,
  type AdminAuditLogRecord,
  type AdminUserSummary,
  type AvailabilityUpdateRecord,
  type DiscoverEventsQuery,
  type EventCategory,
  type EventReportRecord,
  type NotificationPreference,
  type NotificationRecord,
  type OrganiserVerificationRecord,
  type VisitorReportRecord,
} from '@annaconnect/shared';
import { createApp } from '../src/app';
import { createAuthService } from '../src/services/auth';
import type {
  AuthStore,
  StoredRefreshToken,
  StoredUserRecord,
} from '../src/services/auth-store';
import { createDashboardService } from '../src/services/dashboard';
import type { DashboardStore } from '../src/services/dashboard-store';
import type { EmailAdapter, EmailMessage } from '../src/services/email';
import { createEventService } from '../src/services/events';
import type {
  DiscoveredStoredEvent,
  EventStore,
  StoredEventImage,
  StoredEventRecord,
} from '../src/services/event-store';
import { createNotificationService } from '../src/services/notifications';
import type { NotificationStore } from '../src/services/notification-store';
import {
  createSocketIoRealtimeHub,
  type RealtimeHub,
} from '../src/services/realtime';
import type { StorageService } from '../src/services/storage';
import { signAccessToken } from '../src/services/tokens';

const JWT_SECRET = 'phase8-e2e-full-workflow-secret-key-32-chars';

describe('Phase 8 end-to-end platform workflows with Socket.IO', () => {
  it('runs the complete seeker, organiser, realtime Socket.IO, notification, and admin moderation journey', async () => {
    const users = new Map<string, StoredUserRecord>();
    const refreshTokens = new Map<string, StoredRefreshToken>();
    const organisers = new Map<
      string,
      { id: string; userId: string; organisationName: string; verifiedAt: Date | null }
    >();
    const categories: EventCategory[] = [
      { id: randomUUID(), slug: 'bhandara', name: 'Bhandara' },
    ];
    const events = new Map<string, StoredEventRecord>();
    const favourites = new Map<string, Set<string>>();
    const views = new Set<string>();
    const availabilityUpdates = new Map<string, AvailabilityUpdateRecord[]>();
    const visitorReports = new Map<string, VisitorReportRecord[]>();
    const verifications = new Map<string, OrganiserVerificationRecord>();
    const reports = new Map<string, EventReportRecord>();
    const auditLogs: AdminAuditLogRecord[] = [];
    const preferences = new Map<string, NotificationPreference>();
    const notifications: NotificationRecord[] = [];
    const sentEmails: EmailMessage[] = [];
    const storageObjects = new Map<string, { body: Buffer; contentType: string }>();

    const adminId = randomUUID();
    users.set(adminId, {
      id: adminId,
      email: 'admin@annaconnect.test',
      passwordHash: null,
      status: 'ACTIVE',
      emailVerifiedAt: null,
      roles: ['USER', 'ADMIN'],
      profile: { displayName: 'Admin', phone: null, city: null },
      organiser: null,
    });

    const authStore: AuthStore = {
      async findUserByEmail(email) {
        for (const u of users.values()) if (u.email === email) return u;
        return null;
      },
      async findUserById(id) {
        return users.get(id) ?? null;
      },
      async createUserWithSession(input) {
        const userId = randomUUID();
        let orgSummary: StoredUserRecord['organiser'] = null;
        if (input.role === 'ORGANISER' && input.organisationName) {
          const orgId = randomUUID();
          organisers.set(orgId, {
            id: orgId,
            userId,
            organisationName: input.organisationName,
            verifiedAt: null,
          });
          orgSummary = {
            id: orgId,
            organisationName: input.organisationName,
            verifiedAt: null,
          };
        }
        const record: StoredUserRecord = {
          id: userId,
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
          organiser: orgSummary,
        };
        users.set(userId, record);
        refreshTokens.set(input.refreshTokenHash, {
          id: randomUUID(),
          userId,
          tokenHash: input.refreshTokenHash,
          familyId: input.familyId,
          expiresAt: input.refreshExpiresAt,
          revokedAt: null,
        });
        const { passwordHash: _p, ...pub } = record;
        void _p;
        return pub;
      },
      async createRefreshToken(input) {
        refreshTokens.set(input.tokenHash, {
          id: randomUUID(),
          userId: input.userId,
          tokenHash: input.tokenHash,
          familyId: input.familyId,
          expiresAt: input.expiresAt,
          revokedAt: null,
        });
      },
      async findRefreshTokenByHash(hash) {
        return refreshTokens.get(hash) ?? null;
      },
      async rotateRefreshToken() {},
      async revokeRefreshTokenByHash() {},
      async revokeRefreshTokenFamily() {},
      async revokeAllUserRefreshTokens() {},
    };

    const getPref = (userId: string): NotificationPreference => {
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
    };

    const notificationStore: NotificationStore = {
      async listNotifications(userId) {
        const owned = notifications.filter((n) => n.userId === userId);
        return {
          notifications: owned,
          unreadCount: owned.filter((n) => !n.readAt).length,
        };
      },
      async markRead(id, userId) {
        const found = notifications.find((n) => n.id === id && n.userId === userId);
        if (!found) return null;
        found.readAt = new Date().toISOString();
        return found;
      },
      async markAllRead() {
        return 0;
      },
      async getOrCreatePreferences(userId) {
        return getPref(userId);
      },
      async updatePreferences(userId, input) {
        const cur = getPref(userId);
        const next: NotificationPreference = {
          inApp: input.inApp ?? cur.inApp,
          email: input.email ?? cur.email,
          nearbyEvents: input.nearbyEvents ?? cur.nearbyEvents,
          availabilityChanges:
            input.availabilityChanges ?? cur.availabilityChanges,
          city: input.city !== undefined ? input.city : cur.city,
          updatedAt: new Date().toISOString(),
        };
        preferences.set(userId, next);
        return next;
      },
      async listDeviceTokens() {
        return [];
      },
      async upsertDeviceToken(_userId, input) {
        return {
          id: randomUUID(),
          token: input.token,
          platform: input.platform,
          createdAt: new Date().toISOString(),
        };
      },
      async deleteDeviceToken() {
        return false;
      },
      async findNearbySubscriberIds(city) {
        const out: string[] = [];
        for (const [uid, p] of preferences.entries()) {
          if (
            p.nearbyEvents &&
            p.city &&
            p.city.toLowerCase() === city.toLowerCase()
          ) {
            out.push(uid);
          }
        }
        return out;
      },
      async findFavouriteWatcherIds(eventId, requireAvailabilityPref) {
        const watchers = favourites.get(eventId) ?? new Set<string>();
        return [...watchers].filter(
          (uid) => !requireAvailabilityPref || getPref(uid).availabilityChanges,
        );
      },
      async findOrganiserUserId(orgId) {
        return organisers.get(orgId)?.userId ?? null;
      },
      async findDeliveryTargets(userIds) {
        return userIds.map((uid) => {
          const p = getPref(uid);
          return {
            userId: uid,
            email: users.get(uid)?.email ?? 'user@example.com',
            inApp: p.inApp,
            emailEnabled: p.email,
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

    const emailAdapter: EmailAdapter = {
      async send(msg) {
        sentEmails.push(msg);
      },
    };
    const notificationService = createNotificationService({
      store: notificationStore,
      email: emailAdapter,
    });

    const eventStore: EventStore = {
      async listCategories() {
        return categories;
      },
      async findCategoryBySlug(slug) {
        return categories.find((c) => c.slug === slug) ?? null;
      },
      async findOrganiserByUserId(userId) {
        for (const o of organisers.values()) if (o.userId === userId) return o;
        return null;
      },
      async createEvent(input) {
        const org = organisers.get(input.organiserId)!;
        const cat = categories.find((c) => c.id === input.categoryId)!;
        const id = randomUUID();
        const now = new Date().toISOString();
        const rec: StoredEventRecord = {
          id,
          organiserId: org.id,
          organiserUserId: org.userId,
          organiserName: org.organisationName,
          organiserVerified: Boolean(org.verifiedAt),
          category: cat,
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
          verificationStatus: 'PENDING',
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
        events.set(id, rec);
        return rec;
      },
      async findEventById(id) {
        return events.get(id) ?? null;
      },
      async listEventsByOrganiserUserId(userId) {
        return [...events.values()].filter((e) => e.organiserUserId === userId);
      },
      async discoverEvents(
        query: DiscoverEventsQuery & { viewerUserId?: string },
      ): Promise<DiscoveredStoredEvent[]> {
        return [...events.values()]
          .filter((ev) => ev.status === 'PUBLISHED')
          .filter(
            (ev) =>
              !query.city ||
              ev.city.toLowerCase().includes(query.city.toLowerCase()),
          )
          .map((ev) => ({
            event: ev,
            distanceKm:
              query.latitude !== undefined ? 0.5 : null,
            isFavourited: query.viewerUserId
              ? Boolean(favourites.get(ev.id)?.has(query.viewerUserId))
              : false,
            favouriteCount: favourites.get(ev.id)?.size ?? 0,
          }));
      },
      async getFavouriteStatus(eventId, userId) {
        const set = favourites.get(eventId) ?? new Set<string>();
        return {
          isFavourited: userId ? set.has(userId) : false,
          favouriteCount: set.size,
        };
      },
      async addFavourite(eventId, userId) {
        const set = favourites.get(eventId) ?? new Set<string>();
        set.add(userId);
        favourites.set(eventId, set);
        return set.size;
      },
      async removeFavourite(eventId, userId) {
        const set = favourites.get(eventId);
        if (set) set.delete(userId);
        return set?.size ?? 0;
      },
      async listFavouriteEvents() {
        return [];
      },
      async recordEventView(eventId, viewerHash) {
        views.add(`${eventId}:${viewerHash}`);
      },
      async updateAvailability(input) {
        const ev = events.get(input.eventId);
        if (!ev) return null;
        const now = new Date().toISOString();
        const updated: StoredEventRecord = {
          ...ev,
          availability: input.availability,
          remainingServings: input.remainingServings,
          availabilityUpdatedAt: now,
          updatedAt: now,
        };
        events.set(ev.id, updated);
        const upd: AvailabilityUpdateRecord = {
          id: randomUUID(),
          eventId: ev.id,
          actorId: input.actorId,
          actorName: ev.organiserName,
          availability: input.availability,
          remainingServings: input.remainingServings,
          createdAt: now,
        };
        const list = availabilityUpdates.get(ev.id) ?? [];
        list.unshift(upd);
        availabilityUpdates.set(ev.id, list);
        return { event: updated, update: upd };
      },
      async findRecentVisitorReport() {
        return null;
      },
      async createVisitorReport(input) {
        const rep: VisitorReportRecord = {
          id: randomUUID(),
          eventId: input.eventId,
          userId: input.userId,
          reporterName: users.get(input.userId)?.profile?.displayName ?? 'Visitor',
          availability: input.availability,
          createdAt: new Date().toISOString(),
        };
        const list = visitorReports.get(input.eventId) ?? [];
        list.unshift(rep);
        visitorReports.set(input.eventId, list);
        return rep;
      },
      async listAvailabilityFeed(eventId) {
        return {
          updates: availabilityUpdates.get(eventId) ?? [],
          visitorReports: visitorReports.get(eventId) ?? [],
        };
      },
      async updateEvent() {
        return null;
      },
      async updateEventStatus(eventId, status, availability) {
        const ev = events.get(eventId);
        if (!ev) return null;
        const updated: StoredEventRecord = {
          ...ev,
          status,
          availability: availability ?? ev.availability,
          updatedAt: new Date().toISOString(),
        };
        events.set(eventId, updated);
        return updated;
      },
      async addEventImage(input) {
        const ev = events.get(input.eventId)!;
        const id = randomUUID();
        const img: StoredEventImage = {
          id,
          storageKey: input.storageKey,
          altText: input.altText,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          sortOrder: input.sortOrder,
          url: `/api/v1/events/${input.eventId}/images/${id}`,
        };
        ev.images.push(img);
        return img;
      },
      async findEventImage(eventId, imageId) {
        return events.get(eventId)?.images.find((i) => i.id === imageId) ?? null;
      },
      async deleteEventImage() {
        return null;
      },
    };

    const dashboardStore: DashboardStore = {
      async findOrganiserByUserId(userId) {
        for (const o of organisers.values()) if (o.userId === userId) return o;
        return null;
      },
      async getOrganiserDashboard() {
        return null;
      },
      async findPendingVerificationByOrganiser() {
        return null;
      },
      async createVerificationRequest(input) {
        const org = organisers.get(input.organiserId)!;
        const rec: OrganiserVerificationRecord = {
          id: randomUUID(),
          organiserId: org.id,
          organiserName: org.organisationName,
          organiserEmail: users.get(org.userId)!.email,
          status: 'PENDING',
          evidenceKey: input.evidenceKey,
          reviewNote: null,
          reviewedAt: null,
          createdAt: new Date().toISOString(),
        };
        verifications.set(rec.id, rec);
        return rec;
      },
      async findEventForReport(eventId) {
        const ev = events.get(eventId);
        return ev ? { id: ev.id, status: ev.status } : null;
      },
      async findOpenEventReport() {
        return null;
      },
      async createEventReport(input) {
        const ev = events.get(input.eventId)!;
        const rec: EventReportRecord = {
          id: randomUUID(),
          eventId: ev.id,
          eventTitle: ev.title,
          eventCity: ev.city,
          eventStatus: ev.status,
          reporterId: input.reporterId,
          reporterName: users.get(input.reporterId)?.profile?.displayName ?? 'User',
          reason: input.reason,
          status: 'OPEN',
          resolution: null,
          resolvedAt: null,
          createdAt: new Date().toISOString(),
        };
        reports.set(rec.id, rec);
        return rec;
      },
      async getAdminOverview() {
        return {
          totals: {
            totalUsers: users.size,
            activeUsers: users.size,
            suspendedUsers: 0,
            totalOrganisers: organisers.size,
            verifiedOrganisers: [...organisers.values()].filter((o) => o.verifiedAt)
              .length,
            pendingVerifications: 0,
            totalEvents: events.size,
            publishedEvents: [...events.values()].filter(
              (e) => e.status === 'PUBLISHED',
            ).length,
            openReports: [...reports.values()].filter((r) => r.status === 'OPEN')
              .length,
            totalViews: views.size,
            totalFavourites: favourites.size,
          },
          recentAuditLogs: auditLogs,
        };
      },
      async listVerifications() {
        return [...verifications.values()];
      },
      async findVerificationById(id) {
        const v = verifications.get(id);
        return v ? { id: v.id, status: v.status } : null;
      },
      async reviewVerification(input) {
        const v = verifications.get(input.verificationId);
        if (!v) return null;
        const now = new Date();
        v.status = input.status;
        v.reviewNote = input.reviewNote;
        v.reviewedAt = now.toISOString();
        if (input.status === 'APPROVED') {
          const org = organisers.get(v.organiserId)!;
          org.verifiedAt = now;
        }
        auditLogs.unshift({
          id: randomUUID(),
          actorId: input.reviewerId,
          actorEmail: 'admin@annaconnect.test',
          action: 'ORGANISER_VERIFICATION_REVIEWED',
          entityType: 'OrganiserVerification',
          entityId: v.id,
          metadata: { status: input.status },
          createdAt: now.toISOString(),
        });
        return v;
      },
      async listReports() {
        return [...reports.values()];
      },
      async findReportById(id) {
        const r = reports.get(id);
        return r ? { id: r.id, status: r.status } : null;
      },
      async moderateReport(input) {
        const r = reports.get(input.reportId);
        if (!r) return null;
        if (input.cancelEvent) {
          const ev = events.get(r.eventId)!;
          ev.status = 'CANCELLED';
          ev.availability = 'COMPLETED';
          r.eventStatus = 'CANCELLED';
        }
        r.status = input.status;
        r.resolution = input.resolution;
        r.resolvedAt = new Date().toISOString();
        auditLogs.unshift({
          id: randomUUID(),
          actorId: input.moderatorId,
          actorEmail: 'admin@annaconnect.test',
          action: 'EVENT_REPORT_MODERATED',
          entityType: 'EventReport',
          entityId: r.id,
          metadata: { cancelEvent: input.cancelEvent },
          createdAt: new Date().toISOString(),
        });
        return r;
      },
      async listUsers(): Promise<AdminUserSummary[]> {
        return [];
      },
      async updateUserStatus() {
        return null;
      },
    };

    const storage: StorageService = {
      async putObject({ key, body, contentType }) {
        storageObjects.set(key, { body, contentType });
      },
      async getObject(key) {
        return storageObjects.get(key) ?? null;
      },
      async deleteObject(key) {
        storageObjects.delete(key);
      },
    };

    let realtimeRef: RealtimeHub | null = null;
    const eventService = createEventService({
      store: eventStore,
      storage,
      realtime: {
        emitAvailabilityUpdated(p) {
          realtimeRef?.emitAvailabilityUpdated(p);
        },
        emitVisitorReportAdded(p) {
          realtimeRef?.emitVisitorReportAdded(p);
        },
        async close() {},
      },
      notifications: notificationService,
    });
    const dashboardService = createDashboardService(
      dashboardStore,
      notificationService,
    );
    const authService = createAuthService({
      store: authStore,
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
      auth: { service: authService, jwtSecret: JWT_SECRET },
      events: { service: eventService, jwtSecret: JWT_SECRET },
      dashboard: { service: dashboardService, jwtSecret: JWT_SECRET },
      notifications: { service: notificationService, jwtSecret: JWT_SECRET },
    });

    const httpServer = createServer(app);
    realtimeRef = createSocketIoRealtimeHub(httpServer, {
      origin: 'http://localhost:3200',
    });
    await new Promise<void>((resolve) =>
      httpServer.listen(0, '127.0.0.1', () => resolve()),
    );

    const address = httpServer.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const socket = ioClient(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
    });

    try {
      const adminToken = signAccessToken(
        { sub: adminId, roles: ['USER', 'ADMIN'] },
        JWT_SECRET,
        900,
      );

      // 1. Seeker registers and subscribes to New Delhi email + in-app alerts
      const seekerReg = await request(app).post('/api/v1/auth/register').send({
        email: 'seeker.e2e@example.com',
        password: 'strong-password-123',
        displayName: 'E2E Seeker',
      });
      expect(seekerReg.status).toBe(201);
      const seekerToken = seekerReg.body.data.accessToken as string;

      await request(app)
        .patch('/api/v1/notifications/preferences')
        .set('Authorization', `Bearer ${seekerToken}`)
        .send({ nearbyEvents: true, email: true, city: 'New Delhi' });

      // 2. Organiser registers, requests verification, Admin approves
      const orgReg = await request(app).post('/api/v1/auth/register').send({
        email: 'org.e2e@example.com',
        password: 'strong-password-123',
        displayName: 'E2E Organiser',
        role: 'ORGANISER',
        organisationName: 'E2E Seva Trust',
      });
      expect(orgReg.status).toBe(201);
      const orgToken = orgReg.body.data.accessToken as string;

      const verRes = await request(app)
        .post('/api/v1/dashboard/organiser/verification')
        .set('Authorization', `Bearer ${orgToken}`)
        .send({ evidenceNote: 'E2E Trust Deed #42' });
      expect(verRes.status).toBe(201);

      const approveRes = await request(app)
        .post(
          `/api/v1/admin/verifications/${verRes.body.data.verification.id}/review`,
        )
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'APPROVED' });
      expect(approveRes.status).toBe(200);

      // 3. Organiser creates draft, attaches PNG photo, publishes
      const futureStart = new Date(Date.now() + 30 * 60_000).toISOString();
      const futureEnd = new Date(Date.now() + 4 * 60 * 60_000).toISOString();
      const evRes = await request(app)
        .post('/api/v1/events')
        .set('Authorization', `Bearer ${orgToken}`)
        .send({
          title: 'E2E Community Bhandara',
          description: 'Full end-to-end verified meal service.',
          categorySlug: 'bhandara',
          address: '101 Seva Lane',
          city: 'New Delhi',
          state: 'Delhi',
          postalCode: '110001',
          latitude: 28.6139,
          longitude: 77.209,
          startsAt: futureStart,
          endsAt: futureEnd,
          estimatedServings: 200,
          foodItems: [{ name: 'Dal & Rice', diet: 'VEGETARIAN' }],
        });
      expect(evRes.status).toBe(201);
      const eventId = evRes.body.data.event.id as string;

      const pngBytes = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      ]);
      const imgRes = await request(app)
        .post(`/api/v1/events/${eventId}/images`)
        .set('Authorization', `Bearer ${orgToken}`)
        .set('Content-Type', 'image/png')
        .send(pngBytes);
      expect(imgRes.status).toBe(201);

      const pubRes = await request(app)
        .post(`/api/v1/events/${eventId}/publish`)
        .set('Authorization', `Bearer ${orgToken}`);
      expect(pubRes.status).toBe(200);

      // 4. Seeker discovers event, saves favourite, joins live Socket.IO room
      const discRes = await request(app)
        .get('/api/v1/events?latitude=28.6139&longitude=77.2090&radiusKm=10')
        .set('Authorization', `Bearer ${seekerToken}`);
      expect(discRes.status).toBe(200);
      expect(discRes.body.data.events).toHaveLength(1);

      await request(app)
        .post(`/api/v1/events/${eventId}/favourite`)
        .set('Authorization', `Bearer ${seekerToken}`);

      await new Promise<void>((resolve) => {
        if (socket.connected) resolve();
        else socket.once('connect', () => resolve());
      });
      socket.emit(AVAILABILITY_SOCKET_EVENTS.joinEvent, eventId);
      await new Promise((r) => setTimeout(r, 40));

      const receivedSocketUpdate = new Promise<{
        eventId: string;
        remainingServings: number;
      }>((resolve) => {
        socket.once(AVAILABILITY_SOCKET_EVENTS.availabilityUpdated, resolve);
      });

      // 5. Organiser broadcasts live availability -> Socket.IO receives it!
      const availRes = await request(app)
        .post(`/api/v1/events/${eventId}/availability`)
        .set('Authorization', `Bearer ${orgToken}`)
        .send({ availability: 'LIMITED', remainingServings: 30 });
      expect(availRes.status).toBe(200);

      const socketPayload = await receivedSocketUpdate;
      expect(socketPayload.eventId).toBe(eventId);
      expect(socketPayload.remainingServings).toBe(30);

      // 6. Seeker submits visitor report & flags listing -> Admin moderates and cancels
      const confRes = await request(app)
        .post(`/api/v1/events/${eventId}/confirmations`)
        .set('Authorization', `Bearer ${seekerToken}`)
        .send({ availability: 'LIMITED' });
      expect(confRes.status).toBe(201);

      const repRes = await request(app)
        .post(`/api/v1/events/${eventId}/reports`)
        .set('Authorization', `Bearer ${seekerToken}`)
        .send({ reason: 'Venue finished serving early today.' });
      expect(repRes.status).toBe(201);

      const modRes = await request(app)
        .post(
          `/api/v1/admin/reports/${repRes.body.data.report.id}/moderate`,
        )
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'RESOLVED',
          resolution: 'Verified and cancelled listing.',
          cancelEvent: true,
        });
      expect(modRes.status).toBe(200);
      expect(modRes.body.data.report.eventStatus).toBe('CANCELLED');

      // 7. Seeker received NEARBY_EVENT, AVAILABILITY_CHANGED, REPORT_UPDATED, and EVENT_CANCELLED alerts + emails!
      const inbox = await request(app)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${seekerToken}`);
      expect(inbox.status).toBe(200);
      expect(inbox.body.data.notifications.length).toBe(4);
      expect(sentEmails.length).toBe(4);

      const overview = await request(app)
        .get('/api/v1/admin/overview')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(overview.body.data.recentAuditLogs).toHaveLength(2);
    } finally {
      socket.disconnect();
      await realtimeRef.close();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
});
