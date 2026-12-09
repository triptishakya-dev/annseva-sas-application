import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type {
  AvailabilityUpdateRecord,
  DiscoverEventsQuery,
  EventCategory,
  VisitorReportRecord,
} from '@annaconnect/shared';
import { createApp } from '../src/app';
import { createEventService } from '../src/services/events';
import type {
  DiscoveredStoredEvent,
  EventStore,
  OrganiserSummary,
  StoredEventImage,
  StoredEventRecord,
} from '../src/services/event-store';
import type {
  AvailabilityBroadcastPayload,
  RealtimeHub,
  VisitorReportBroadcastPayload,
} from '../src/services/realtime';
import type { StorageService } from '../src/services/storage';
import { signAccessToken } from '../src/services/tokens';

const JWT_SECRET = 'phase3-event-management-test-secret-key-32-chars';

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function createMemoryEventStore(
  organisers: OrganiserSummary[],
): EventStore {
  const categories: EventCategory[] = [
    { id: randomUUID(), slug: 'bhandara', name: 'Bhandara' },
    { id: randomUUID(), slug: 'langar', name: 'Gurudwara Langar' },
    { id: randomUUID(), slug: 'community-kitchen', name: 'Community Kitchen' },
  ];
  const events = new Map<string, StoredEventRecord>();
  const favourites = new Map<string, Set<string>>();
  const views = new Set<string>();
  const availabilityUpdates = new Map<string, AvailabilityUpdateRecord[]>();
  const visitorReports = new Map<string, VisitorReportRecord[]>();

  return {
    async listCategories() {
      return categories;
    },
    async findCategoryBySlug(slug) {
      return categories.find((c) => c.slug === slug) ?? null;
    },
    async findOrganiserByUserId(userId) {
      return organisers.find((o) => o.userId === userId) ?? null;
    },
    async createEvent(input) {
      const id = randomUUID();
      const org = organisers.find((o) => o.id === input.organiserId)!;
      const cat = categories.find((c) => c.id === input.categoryId)!;
      const now = new Date().toISOString();
      const record: StoredEventRecord = {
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
      events.set(id, record);
      return record;
    },
    async findEventById(eventId) {
      return events.get(eventId) ?? null;
    },
    async listEventsByOrganiserUserId(userId) {
      return [...events.values()].filter((e) => e.organiserUserId === userId);
    },
    async discoverEvents(
      query: DiscoverEventsQuery & { viewerUserId?: string },
    ): Promise<DiscoveredStoredEvent[]> {
      const hasGeo =
        query.latitude !== undefined && query.longitude !== undefined;
      const matches: DiscoveredStoredEvent[] = [];

      for (const ev of events.values()) {
        const allowedStatus = query.includeCompleted
          ? ev.status === 'PUBLISHED' || ev.status === 'COMPLETED'
          : ev.status === 'PUBLISHED';
        if (!allowedStatus) continue;
        if (!query.includeDemo && ev.isDemo) continue;
        if (
          query.city &&
          !ev.city.toLowerCase().includes(query.city.toLowerCase())
        ) {
          continue;
        }
        if (query.categorySlug && ev.category.slug !== query.categorySlug) {
          continue;
        }
        if (query.diet && ev.diet !== query.diet) continue;
        if (query.availability && ev.availability !== query.availability) {
          continue;
        }
        if (query.q) {
          const needle = query.q.toLowerCase();
          const haystack = `${ev.title} ${ev.description} ${ev.address} ${ev.city}`.toLowerCase();
          if (!haystack.includes(needle)) continue;
        }

        const distanceKm = hasGeo
          ? Number(
              haversineKm(
                query.latitude!,
                query.longitude!,
                ev.latitude,
                ev.longitude,
              ).toFixed(2),
            )
          : null;
        if (distanceKm !== null && distanceKm > query.radiusKm) continue;

        const favUsers = favourites.get(ev.id) ?? new Set<string>();
        matches.push({
          event: ev,
          distanceKm,
          isFavourited: query.viewerUserId
            ? favUsers.has(query.viewerUserId)
            : false,
          favouriteCount: favUsers.size,
        });
      }

      matches.sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
        return a.event.startsAt.localeCompare(b.event.startsAt);
      });
      return matches.slice(0, query.limit);
    },
    async getFavouriteStatus(eventId, userId) {
      const favUsers = favourites.get(eventId) ?? new Set<string>();
      return {
        isFavourited: userId ? favUsers.has(userId) : false,
        favouriteCount: favUsers.size,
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
    async listFavouriteEvents(userId) {
      const out: DiscoveredStoredEvent[] = [];
      for (const [eventId, users] of favourites.entries()) {
        if (!users.has(userId)) continue;
        const ev = events.get(eventId);
        if (!ev) continue;
        out.push({
          event: ev,
          distanceKm: null,
          isFavourited: true,
          favouriteCount: users.size,
        });
      }
      return out;
    },
    async recordEventView(eventId, viewerHash) {
      views.add(`${eventId}:${viewerHash}`);
    },
    async updateAvailability(input) {
      const existing = events.get(input.eventId);
      if (!existing) return null;
      const nowIso = new Date().toISOString();
      const updated: StoredEventRecord = {
        ...existing,
        availability: input.availability,
        remainingServings: input.remainingServings,
        availabilityUpdatedAt: nowIso,
        updatedAt: nowIso,
      };
      events.set(input.eventId, updated);
      const update: AvailabilityUpdateRecord = {
        id: randomUUID(),
        eventId: input.eventId,
        actorId: input.actorId,
        actorName: 'Organiser',
        availability: input.availability,
        remainingServings: input.remainingServings,
        createdAt: nowIso,
      };
      const list = availabilityUpdates.get(input.eventId) ?? [];
      list.unshift(update);
      availabilityUpdates.set(input.eventId, list);
      return { event: updated, update };
    },
    async findRecentVisitorReport(eventId, userId, since) {
      const list = visitorReports.get(eventId) ?? [];
      const match = list.find(
        (r) =>
          r.userId === userId && new Date(r.createdAt).getTime() >= since.getTime(),
      );
      return match ? { createdAt: new Date(match.createdAt) } : null;
    },
    async createVisitorReport(input) {
      const report: VisitorReportRecord = {
        id: randomUUID(),
        eventId: input.eventId,
        userId: input.userId,
        reporterName: 'Community visitor',
        availability: input.availability,
        createdAt: new Date().toISOString(),
      };
      const list = visitorReports.get(input.eventId) ?? [];
      list.unshift(report);
      visitorReports.set(input.eventId, list);
      return report;
    },
    async listAvailabilityFeed(eventId) {
      return {
        updates: [...(availabilityUpdates.get(eventId) ?? [])],
        visitorReports: [...(visitorReports.get(eventId) ?? [])],
      };
    },
    async updateEvent(eventId, input) {
      const existing = events.get(eventId);
      if (!existing) return null;
      const cat = input.categoryId
        ? categories.find((c) => c.id === input.categoryId)!
        : existing.category;
      const updated: StoredEventRecord = {
        ...existing,
        category: cat,
        title: input.title ?? existing.title,
        description: input.description ?? existing.description,
        address: input.address ?? existing.address,
        city: input.city ?? existing.city,
        state: input.state ?? existing.state,
        postalCode: input.postalCode ?? existing.postalCode,
        latitude: input.latitude ?? existing.latitude,
        longitude: input.longitude ?? existing.longitude,
        startsAt: input.startsAt
          ? input.startsAt.toISOString()
          : existing.startsAt,
        endsAt: input.endsAt ? input.endsAt.toISOString() : existing.endsAt,
        timezone: input.timezone ?? existing.timezone,
        diet: input.diet ?? existing.diet,
        estimatedServings:
          input.estimatedServings ?? existing.estimatedServings,
        remainingServings:
          input.remainingServings ?? existing.remainingServings,
        availability: input.availability ?? existing.availability,
        availabilityUpdatedAt: input.availabilityUpdatedAt
          ? input.availabilityUpdatedAt.toISOString()
          : existing.availabilityUpdatedAt,
        contactPhone:
          input.contactPhone !== undefined
            ? input.contactPhone
            : existing.contactPhone,
        foodItems: input.foodItems
          ? input.foodItems.map((fi) => ({
              id: randomUUID(),
              name: fi.name,
              diet: fi.diet,
              notes: fi.notes ?? null,
            }))
          : existing.foodItems,
        updatedAt: new Date().toISOString(),
      };
      events.set(eventId, updated);
      return updated;
    },
    async updateEventStatus(eventId, status, availability) {
      const existing = events.get(eventId);
      if (!existing) return null;
      const updated: StoredEventRecord = {
        ...existing,
        status,
        availability: availability ?? existing.availability,
        updatedAt: new Date().toISOString(),
      };
      events.set(eventId, updated);
      return updated;
    },
    async addEventImage(input) {
      const existing = events.get(input.eventId)!;
      const imageId = randomUUID();
      const image: StoredEventImage = {
        id: imageId,
        storageKey: input.storageKey,
        altText: input.altText,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        sortOrder: input.sortOrder,
        url: `/api/v1/events/${input.eventId}/images/${imageId}`,
      };
      existing.images.push(image);
      return image;
    },
    async findEventImage(eventId, imageId) {
      return (
        events.get(eventId)?.images.find((img) => img.id === imageId) ?? null
      );
    },
    async deleteEventImage(eventId, imageId) {
      const event = events.get(eventId);
      if (!event) return null;
      const idx = event.images.findIndex((img) => img.id === imageId);
      if (idx === -1) return null;
      const [removed] = event.images.splice(idx, 1);
      return removed ?? null;
    },
  };
}

function createMemoryStorage(): StorageService {
  const objects = new Map<string, { body: Buffer; contentType: string }>();
  return {
    async putObject({ key, body, contentType }) {
      objects.set(key, { body, contentType });
    },
    async getObject(key) {
      return objects.get(key) ?? null;
    },
    async deleteObject(key) {
      objects.delete(key);
    },
  };
}

function buildTestHarness() {
  const org1UserId = randomUUID();
  const org2UserId = randomUUID();
  const regularUserId = randomUUID();
  const store = createMemoryEventStore([
    {
      id: randomUUID(),
      userId: org1UserId,
      organisationName: 'Seva Rasoi Trust',
      verifiedAt: null,
    },
    {
      id: randomUUID(),
      userId: org2UserId,
      organisationName: 'Annapurna Kitchen',
      verifiedAt: new Date(),
    },
  ]);
  const storage = createMemoryStorage();
  const emittedAvailability: AvailabilityBroadcastPayload[] = [];
  const emittedReports: VisitorReportBroadcastPayload[] = [];
  const realtime: RealtimeHub = {
    emitAvailabilityUpdated(payload) {
      emittedAvailability.push(payload);
    },
    emitVisitorReportAdded(payload) {
      emittedReports.push(payload);
    },
    async close() {},
  };
  const service = createEventService({ store, storage, realtime });
  const app = createApp({
    origin: 'http://localhost:3200',
    health: async () => ({
      status: 'ok',
      service: 'annaconnect-api',
      checks: { database: true, redis: true, storage: true },
    }),
    events: { service, jwtSecret: JWT_SECRET },
  });

  const org1Token = signAccessToken(
    { sub: org1UserId, roles: ['USER', 'ORGANISER'] },
    JWT_SECRET,
    900,
  );
  const org2Token = signAccessToken(
    { sub: org2UserId, roles: ['USER', 'ORGANISER'] },
    JWT_SECRET,
    900,
  );
  const userToken = signAccessToken(
    { sub: regularUserId, roles: ['USER'] },
    JWT_SECRET,
    900,
  );

  return {
    app,
    org1Token,
    org2Token,
    userToken,
    emittedAvailability,
    emittedReports,
  };
}

const samplePayload = {
  title: 'Morning Temple Bhandara',
  description: 'Free freshly prepared vegetarian meal open to everyone.',
  categorySlug: 'bhandara',
  address: '12 Mandir Marg, Connaught Place',
  city: 'New Delhi',
  state: 'Delhi',
  postalCode: '110001',
  latitude: 28.6328,
  longitude: 77.2197,
  startsAt: '2026-12-25T06:00:00.000Z',
  endsAt: '2026-12-25T10:00:00.000Z',
  estimatedServings: 250,
  foodItems: [
    { name: 'Puri', diet: 'VEGETARIAN', notes: 'Hot whole wheat' },
    { name: 'Aloo Sabzi', diet: 'VEGETARIAN' },
  ],
};

describe('Phase 3 event management API', () => {
  it('lists event categories publicly and restricts event creation to organisers', async () => {
    const { app, userToken } = buildTestHarness();

    const cats = await request(app).get('/api/v1/events/categories');
    expect(cats.status).toBe(200);
    expect(cats.body.data.categories.length).toBeGreaterThanOrEqual(3);

    const anonCreate = await request(app)
      .post('/api/v1/events')
      .send(samplePayload);
    expect(anonCreate.status).toBe(401);

    const userCreate = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send(samplePayload);
    expect(userCreate.status).toBe(403);
  });

  it('supports draft creation, owner-only draft visibility, updates, publishing, and cancellation', async () => {
    const { app, org1Token, org2Token } = buildTestHarness();

    const created = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${org1Token}`)
      .send(samplePayload);
    expect(created.status).toBe(201);
    const eventId = created.body.data.event.id as string;
    expect(created.body.data.event.status).toBe('DRAFT');
    expect(created.body.data.event.foodItems).toHaveLength(2);

    // Anonymous and other organisers cannot view an unpublished draft
    expect((await request(app).get(`/api/v1/events/${eventId}`)).status).toBe(
      404,
    );
    expect(
      (
        await request(app)
          .get(`/api/v1/events/${eventId}`)
          .set('Authorization', `Bearer ${org2Token}`)
      ).status,
    ).toBe(404);

    // Owner can view draft and list their own events
    const ownerGet = await request(app)
      .get(`/api/v1/events/${eventId}`)
      .set('Authorization', `Bearer ${org1Token}`);
    expect(ownerGet.status).toBe(200);

    const mine = await request(app)
      .get('/api/v1/events/mine')
      .set('Authorization', `Bearer ${org1Token}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.events).toHaveLength(1);

    // Another organiser cannot edit or publish
    const forbiddenEdit = await request(app)
      .patch(`/api/v1/events/${eventId}`)
      .set('Authorization', `Bearer ${org2Token}`)
      .send({ title: 'Hijacked Title' });
    expect(forbiddenEdit.status).toBe(403);

    // Owner updates servings and menu
    const updated = await request(app)
      .patch(`/api/v1/events/${eventId}`)
      .set('Authorization', `Bearer ${org1Token}`)
      .send({
        remainingServings: 40,
        foodItems: [{ name: 'Khichdi', diet: 'VEGETARIAN' }],
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data.event.availability).toBe('LIMITED');
    expect(updated.body.data.event.foodItems[0].name).toBe('Khichdi');

    // Publish makes it publicly visible
    const published = await request(app)
      .post(`/api/v1/events/${eventId}/publish`)
      .set('Authorization', `Bearer ${org1Token}`);
    expect(published.status).toBe(200);
    expect(published.body.data.event.status).toBe('PUBLISHED');

    const publicGet = await request(app).get(`/api/v1/events/${eventId}`);
    expect(publicGet.status).toBe(200);

    // Cancel locks further edits
    const cancelled = await request(app)
      .post(`/api/v1/events/${eventId}/cancel`)
      .set('Authorization', `Bearer ${org1Token}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.event.status).toBe('CANCELLED');

    const lockedEdit = await request(app)
      .patch(`/api/v1/events/${eventId}`)
      .set('Authorization', `Bearer ${org1Token}`)
      .send({ title: 'After Cancel' });
    expect(lockedEdit.status).toBe(409);
  });

  it('validates image magic bytes, enforces draft image privacy, and deletes images', async () => {
    const { app, org1Token } = buildTestHarness();

    const created = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${org1Token}`)
      .send(samplePayload);
    const eventId = created.body.data.event.id as string;

    // Spoofed text bytes with image/png header must fail
    const spoofed = await request(app)
      .post(`/api/v1/events/${eventId}/images`)
      .set('Authorization', `Bearer ${org1Token}`)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('not-actually-a-png-file-payload'));
    expect(spoofed.status).toBe(400);
    expect(spoofed.body.error.code).toBe('INVALID_IMAGE');

    // Valid PNG magic bytes + minimal bytes
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const uploaded = await request(app)
      .post(`/api/v1/events/${eventId}/images`)
      .set('Authorization', `Bearer ${org1Token}`)
      .set('Content-Type', 'image/png')
      .set('X-Image-Alt', encodeURIComponent('Community kitchen serving line'))
      .send(pngBytes);
    expect(uploaded.status).toBe(201);
    const imageId = uploaded.body.data.image.id as string;

    // Draft image hidden from anonymous user, visible to owner
    expect(
      (await request(app).get(`/api/v1/events/${eventId}/images/${imageId}`))
        .status,
    ).toBe(404);

    const ownerFetch = await request(app)
      .get(`/api/v1/events/${eventId}/images/${imageId}`)
      .set('Authorization', `Bearer ${org1Token}`);
    expect(ownerFetch.status).toBe(200);
    expect(ownerFetch.headers['content-type']).toContain('image/png');
    expect(Buffer.compare(ownerFetch.body as Buffer, pngBytes)).toBe(0);

    // Publish makes image readable publicly
    await request(app)
      .post(`/api/v1/events/${eventId}/publish`)
      .set('Authorization', `Bearer ${org1Token}`);
    expect(
      (await request(app).get(`/api/v1/events/${eventId}/images/${imageId}`))
        .status,
    ).toBe(200);

    // Owner deletes image
    const del = await request(app)
      .delete(`/api/v1/events/${eventId}/images/${imageId}`)
      .set('Authorization', `Bearer ${org1Token}`);
    expect(del.status).toBe(200);
    expect(
      (await request(app).get(`/api/v1/events/${eventId}/images/${imageId}`))
        .status,
    ).toBe(404);
  });

  it('supports Phase 4 discovery search with radius/filters and user favourites', async () => {
    const { app, org1Token, userToken } = buildTestHarness();

    // Nearby published Delhi Bhandara
    const delhiRes = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${org1Token}`)
      .send({ ...samplePayload, publishNow: true });
    expect(delhiRes.status).toBe(201);
    const delhiId = delhiRes.body.data.event.id as string;

    // Distant published Mumbai Langar (should be excluded by 25 km Delhi radius)
    const mumbaiRes = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${org1Token}`)
      .send({
        ...samplePayload,
        title: 'Mumbai Community Langar',
        categorySlug: 'langar',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400001',
        latitude: 19.076,
        longitude: 72.8777,
        publishNow: true,
      });
    expect(mumbaiRes.status).toBe(201);

    // Unpublished draft (must never appear in discovery)
    await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${org1Token}`)
      .send({ ...samplePayload, title: 'Secret Draft Bhandara' });

    // Radius search around New Delhi
    const nearby = await request(app).get(
      '/api/v1/events?latitude=28.6139&longitude=77.2090&radiusKm=15',
    );
    expect(nearby.status).toBe(200);
    expect(nearby.body.data.events).toHaveLength(1);
    expect(nearby.body.data.events[0].id).toBe(delhiId);
    expect(nearby.body.data.events[0].distanceKm).toBeLessThan(10);

    // City + category filter without geo
    const mumbaiOnly = await request(app).get(
      '/api/v1/events?city=Mumbai&categorySlug=langar',
    );
    expect(mumbaiOnly.status).toBe(200);
    expect(mumbaiOnly.body.data.events).toHaveLength(1);
    expect(mumbaiOnly.body.data.events[0].city).toBe('Mumbai');

    // User favourites workflow
    const favAdd = await request(app)
      .post(`/api/v1/events/${delhiId}/favourite`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(favAdd.status).toBe(200);
    expect(favAdd.body.data).toEqual({ isFavourited: true, favouriteCount: 1 });

    const favList = await request(app)
      .get('/api/v1/events/favourites')
      .set('Authorization', `Bearer ${userToken}`);
    expect(favList.status).toBe(200);
    expect(favList.body.data.events).toHaveLength(1);
    expect(favList.body.data.events[0].id).toBe(delhiId);

    const detail = await request(app)
      .get(`/api/v1/events/${delhiId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.event.isFavourited).toBe(true);
    expect(detail.body.data.event.favouriteCount).toBe(1);

    const favRemove = await request(app)
      .delete(`/api/v1/events/${delhiId}/favourite`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(favRemove.status).toBe(200);
    expect(favRemove.body.data).toEqual({
      isFavourited: false,
      favouriteCount: 0,
    });
  });

  it('tracks Phase 5 availability history, emits realtime events, and isolates visitor reports', async () => {
    const {
      app,
      org1Token,
      org2Token,
      userToken,
      emittedAvailability,
      emittedReports,
    } = buildTestHarness();

    const futureStart = new Date(Date.now() + 30 * 60_000).toISOString();
    const futureEnd = new Date(Date.now() + 3 * 60 * 60_000).toISOString();

    const created = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${org1Token}`)
      .send({
        ...samplePayload,
        startsAt: futureStart,
        endsAt: futureEnd,
        publishNow: true,
      });
    expect(created.status).toBe(201);
    const eventId = created.body.data.event.id as string;

    // Non-owner organiser cannot update availability
    const forbiddenUpdate = await request(app)
      .post(`/api/v1/events/${eventId}/availability`)
      .set('Authorization', `Bearer ${org2Token}`)
      .send({ availability: 'LIMITED', remainingServings: 20 });
    expect(forbiddenUpdate.status).toBe(403);

    // Owner updates availability and servings
    const updated = await request(app)
      .post(`/api/v1/events/${eventId}/availability`)
      .set('Authorization', `Bearer ${org1Token}`)
      .send({ availability: 'LIMITED', remainingServings: 35 });
    expect(updated.status).toBe(200);
    expect(updated.body.data.event.availability).toBe('LIMITED');
    expect(updated.body.data.event.remainingServings).toBe(35);
    expect(emittedAvailability).toHaveLength(1);
    expect(emittedAvailability[0]?.eventId).toBe(eventId);

    // Visitor submits confirmation — must NOT overwrite organiser's LIMITED/35 status
    const confirmRes = await request(app)
      .post(`/api/v1/events/${eventId}/confirmations`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ availability: 'FINISHED' });
    expect(confirmRes.status).toBe(201);
    expect(emittedReports).toHaveLength(1);

    // Cooldown rejects immediate duplicate confirmation from same user
    const duplicateConfirm = await request(app)
      .post(`/api/v1/events/${eventId}/confirmations`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ availability: 'FINISHED' });
    expect(duplicateConfirm.status).toBe(429);

    // Feed shows organiser's official LIMITED status + history + visitor summary
    const feed = await request(app).get(`/api/v1/events/${eventId}/availability`);
    expect(feed.status).toBe(200);
    expect(feed.body.data.availability).toBe('LIMITED');
    expect(feed.body.data.remainingServings).toBe(35);
    expect(feed.body.data.isFresh).toBe(true);
    expect(feed.body.data.updates).toHaveLength(1);
    expect(feed.body.data.visitorReports).toHaveLength(1);
    expect(feed.body.data.recentVisitorSummary).toEqual({
      available: 0,
      limited: 0,
      finished: 1,
      total: 1,
    });
  });
});
