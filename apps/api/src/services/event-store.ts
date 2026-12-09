import { randomUUID } from 'node:crypto';
import { database, Prisma } from '@annaconnect/database';
import type {
  AvailabilityUpdateRecord,
  Diet,
  DiscoverEventsQuery,
  EventCategory,
  EventFoodItemInput,
  EventImage,
  EventRecord,
  EventStatus,
  VerificationStatus,
  VisitorReportRecord,
} from '@annaconnect/shared';

export type StoredEventImage = EventImage & {
  storageKey: string;
};

export type StoredEventRecord = Omit<EventRecord, 'images'> & {
  organiserUserId: string;
  images: StoredEventImage[];
};

export type OrganiserSummary = {
  id: string;
  userId: string;
  organisationName: string;
  verifiedAt: Date | null;
};

export type CreateEventStoreInput = {
  organiserId: string;
  categoryId: string;
  title: string;
  description: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  startsAt: Date;
  endsAt: Date;
  timezone: string;
  diet: Diet;
  estimatedServings: number;
  remainingServings: number;
  availability: 'AVAILABLE' | 'LIMITED' | 'FINISHED' | 'COMPLETED';
  availabilityUpdatedAt: Date;
  status: EventStatus;
  contactPhone: string | null;
  foodItems: EventFoodItemInput[];
};

export type UpdateEventStoreInput = {
  categoryId?: string;
  title?: string;
  description?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
  startsAt?: Date;
  endsAt?: Date;
  timezone?: string;
  diet?: Diet;
  estimatedServings?: number;
  remainingServings?: number;
  availability?: 'AVAILABLE' | 'LIMITED' | 'FINISHED' | 'COMPLETED';
  availabilityUpdatedAt?: Date;
  contactPhone?: string | null;
  foodItems?: EventFoodItemInput[];
};

export type DiscoveredStoredEvent = {
  event: StoredEventRecord;
  distanceKm: number | null;
  isFavourited: boolean;
  favouriteCount: number;
};

export interface EventStore {
  listCategories(): Promise<EventCategory[]>;
  findCategoryBySlug(slug: string): Promise<EventCategory | null>;
  findOrganiserByUserId(userId: string): Promise<OrganiserSummary | null>;
  createEvent(input: CreateEventStoreInput): Promise<StoredEventRecord>;
  findEventById(eventId: string): Promise<StoredEventRecord | null>;
  listEventsByOrganiserUserId(userId: string): Promise<StoredEventRecord[]>;
  discoverEvents(
    query: DiscoverEventsQuery & { viewerUserId?: string },
  ): Promise<DiscoveredStoredEvent[]>;
  getFavouriteStatus(
    eventId: string,
    userId?: string,
  ): Promise<{ isFavourited: boolean; favouriteCount: number }>;
  addFavourite(eventId: string, userId: string): Promise<number>;
  removeFavourite(eventId: string, userId: string): Promise<number>;
  listFavouriteEvents(userId: string): Promise<DiscoveredStoredEvent[]>;
  recordEventView(eventId: string, viewerHash: string): Promise<void>;
  updateAvailability(input: {
    eventId: string;
    actorId: string;
    availability: 'AVAILABLE' | 'LIMITED' | 'FINISHED' | 'COMPLETED';
    remainingServings: number;
  }): Promise<{
    event: StoredEventRecord;
    update: AvailabilityUpdateRecord;
  } | null>;
  findRecentVisitorReport(
    eventId: string,
    userId: string,
    since: Date,
  ): Promise<{ createdAt: Date } | null>;
  createVisitorReport(input: {
    eventId: string;
    userId: string;
    availability: 'AVAILABLE' | 'LIMITED' | 'FINISHED';
  }): Promise<VisitorReportRecord>;
  listAvailabilityFeed(eventId: string): Promise<{
    updates: AvailabilityUpdateRecord[];
    visitorReports: VisitorReportRecord[];
  }>;
  updateEvent(
    eventId: string,
    input: UpdateEventStoreInput,
  ): Promise<StoredEventRecord | null>;
  updateEventStatus(
    eventId: string,
    status: EventStatus,
    availability?: 'AVAILABLE' | 'LIMITED' | 'FINISHED' | 'COMPLETED',
  ): Promise<StoredEventRecord | null>;
  addEventImage(input: {
    eventId: string;
    storageKey: string;
    altText: string;
    mimeType: string;
    sizeBytes: number;
    sortOrder: number;
  }): Promise<StoredEventImage>;
  findEventImage(
    eventId: string,
    imageId: string,
  ): Promise<StoredEventImage | null>;
  deleteEventImage(
    eventId: string,
    imageId: string,
  ): Promise<StoredEventImage | null>;
}

const eventInclude = {
  organiser: true,
  category: true,
  foodItems: {
    include: { foodItem: true },
    orderBy: { id: 'asc' },
  },
  images: {
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  },
} satisfies Prisma.EventInclude;

type EventRow = Prisma.EventGetPayload<{ include: typeof eventInclude }>;

function deduplicateFoodItems(items: EventFoodItemInput[]): EventFoodItemInput[] {
  const seen = new Set<string>();
  const result: EventFoodItemInput[] = [];
  for (const item of items) {
    const key = item.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push({
      name: item.name.trim(),
      diet: item.diet,
      notes: item.notes?.trim() || undefined,
    });
  }
  return result;
}

function mapImageRow(
  eventId: string,
  img: {
    id: string;
    storageKey: string;
    altText: string;
    mimeType: string;
    sizeBytes: number;
    sortOrder: number;
  },
): StoredEventImage {
  return {
    id: img.id,
    storageKey: img.storageKey,
    altText: img.altText,
    mimeType: img.mimeType,
    sizeBytes: img.sizeBytes,
    sortOrder: img.sortOrder,
    url: `/api/v1/events/${eventId}/images/${img.id}`,
  };
}

function mapEventRow(
  row: EventRow,
  coords: { latitude: number; longitude: number },
): StoredEventRecord {
  return {
    id: row.id,
    organiserId: row.organiserId,
    organiserUserId: row.organiser.userId,
    organiserName: row.organiser.organisationName,
    organiserVerified: Boolean(row.organiser.verifiedAt),
    category: {
      id: row.category.id,
      slug: row.category.slug,
      name: row.category.name,
    },
    title: row.title,
    description: row.description,
    address: row.address,
    city: row.city,
    state: row.state,
    postalCode: row.postalCode,
    latitude: coords.latitude,
    longitude: coords.longitude,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    timezone: row.timezone,
    diet: row.diet,
    estimatedServings: row.estimatedServings,
    remainingServings: row.remainingServings,
    availability: row.availability,
    availabilityUpdatedAt: row.availabilityUpdatedAt
      ? row.availabilityUpdatedAt.toISOString()
      : null,
    status: row.status,
    verificationStatus: row.verificationStatus as VerificationStatus,
    contactPhone: row.contactPhone,
    isDemo: row.isDemo,
    foodItems: row.foodItems.map((fi) => ({
      id: fi.foodItem.id,
      name: fi.foodItem.name,
      diet: fi.foodItem.diet,
      notes: fi.notes,
    })),
    images: row.images.map((img) => mapImageRow(row.id, img)),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function fetchCoordinatesMap(
  tx: Prisma.TransactionClient | typeof database,
  eventIds: string[],
): Promise<Map<string, { latitude: number; longitude: number }>> {
  const result = new Map<string, { latitude: number; longitude: number }>();
  if (eventIds.length === 0) return result;
  const rows = await tx.$queryRaw<
    { id: string; latitude: number; longitude: number }[]
  >`SELECT id::text AS id, ST_Y(location::geometry) AS latitude, ST_X(location::geometry) AS longitude FROM events WHERE id = ANY(${eventIds}::uuid[])`;
  for (const row of rows) {
    result.set(row.id, {
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
    });
  }
  return result;
}

async function replaceFoodItems(
  tx: Prisma.TransactionClient,
  eventId: string,
  items: EventFoodItemInput[],
): Promise<void> {
  const uniqueItems = deduplicateFoodItems(items);
  await tx.eventFoodItem.deleteMany({ where: { eventId } });
  for (const item of uniqueItems) {
    const food = await tx.foodItem.upsert({
      where: { name: item.name },
      create: { name: item.name, diet: item.diet },
      update: {},
    });
    await tx.eventFoodItem.create({
      data: {
        eventId,
        foodItemId: food.id,
        notes: item.notes ?? null,
      },
    });
  }
}

/** Create a Prisma + PostGIS-backed EventStore for production/runtime use. */
export function createPrismaEventStore(): EventStore {
  return {
    async listCategories() {
      return database.eventCategory.findMany({
        orderBy: { name: 'asc' },
      });
    },

    async findCategoryBySlug(slug) {
      return database.eventCategory.findUnique({ where: { slug } });
    },

    async findOrganiserByUserId(userId) {
      return database.organiserProfile.findUnique({
        where: { userId },
        select: {
          id: true,
          userId: true,
          organisationName: true,
          verifiedAt: true,
        },
      });
    },

    async createEvent(input) {
      const eventId = randomUUID();
      return database.$transaction(async (tx) => {
        await tx.$executeRaw`
          INSERT INTO events (
            id, "organiserId", "categoryId", title, description, address, city, state, "postalCode",
            location, "startsAt", "endsAt", timezone, diet, "estimatedServings", "remainingServings",
            availability, "availabilityUpdatedAt", status, "verificationStatus", "contactPhone", "isDemo", "createdAt", "updatedAt"
          ) VALUES (
            ${eventId}::uuid,
            ${input.organiserId}::uuid,
            ${input.categoryId}::uuid,
            ${input.title},
            ${input.description},
            ${input.address},
            ${input.city},
            ${input.state},
            ${input.postalCode},
            ST_SetSRID(ST_MakePoint(${input.longitude}, ${input.latitude}), 4326)::geography,
            ${input.startsAt},
            ${input.endsAt},
            ${input.timezone},
            ${input.diet}::"Diet",
            ${input.estimatedServings},
            ${input.remainingServings},
            ${input.availability}::"Availability",
            ${input.availabilityUpdatedAt},
            ${input.status}::"EventStatus",
            'PENDING'::"VerificationStatus",
            ${input.contactPhone},
            false,
            NOW(),
            NOW()
          )
        `;

        await replaceFoodItems(tx, eventId, input.foodItems);

        const row = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          include: eventInclude,
        });
        return mapEventRow(row, {
          latitude: input.latitude,
          longitude: input.longitude,
        });
      });
    },

    async findEventById(eventId) {
      const row = await database.event.findUnique({
        where: { id: eventId },
        include: eventInclude,
      });
      if (!row) return null;
      const coordsMap = await fetchCoordinatesMap(database, [row.id]);
      const coords = coordsMap.get(row.id) ?? { latitude: 0, longitude: 0 };
      return mapEventRow(row, coords);
    },

    async listEventsByOrganiserUserId(userId) {
      const rows = await database.event.findMany({
        where: { organiser: { userId } },
        include: eventInclude,
        orderBy: { createdAt: 'desc' },
      });
      const coordsMap = await fetchCoordinatesMap(
        database,
        rows.map((r) => r.id),
      );
      return rows.map((row) =>
        mapEventRow(
          row,
          coordsMap.get(row.id) ?? { latitude: 0, longitude: 0 },
        ),
      );
    },

    async discoverEvents(query) {
      const hasGeo =
        query.latitude !== undefined && query.longitude !== undefined;
      const conditions: Prisma.Sql[] = [
        query.includeCompleted
          ? Prisma.sql`e.status IN ('PUBLISHED'::"EventStatus", 'COMPLETED'::"EventStatus")`
          : Prisma.sql`e.status = 'PUBLISHED'::"EventStatus"`,
      ];

      if (!query.includeDemo) {
        conditions.push(Prisma.sql`e."isDemo" = false`);
      }
      if (query.city) {
        conditions.push(
          Prisma.sql`e.city ILIKE ${`%${query.city}%`}`,
        );
      }
      if (query.categorySlug) {
        conditions.push(Prisma.sql`c.slug = ${query.categorySlug}`);
      }
      if (query.diet) {
        conditions.push(Prisma.sql`e.diet = ${query.diet}::"Diet"`);
      }
      if (query.availability) {
        conditions.push(
          Prisma.sql`e.availability = ${query.availability}::"Availability"`,
        );
      }
      if (query.q) {
        const pattern = `%${query.q}%`;
        conditions.push(
          Prisma.sql`(e.title ILIKE ${pattern} OR e.description ILIKE ${pattern} OR e.address ILIKE ${pattern} OR e.city ILIKE ${pattern})`,
        );
      }
      if (hasGeo) {
        const radiusMeters = query.radiusKm * 1000;
        conditions.push(
          Prisma.sql`ST_DWithin(e.location, ST_SetSRID(ST_MakePoint(${query.longitude!}, ${query.latitude!}), 4326)::geography, ${radiusMeters})`,
        );
      }

      const distanceSelect = hasGeo
        ? Prisma.sql`ST_Distance(e.location, ST_SetSRID(ST_MakePoint(${query.longitude!}, ${query.latitude!}), 4326)::geography) / 1000.0 AS "distanceKm"`
        : Prisma.sql`NULL::double precision AS "distanceKm"`;

      const orderClause = hasGeo
        ? Prisma.sql`ORDER BY "distanceKm" ASC, e."startsAt" ASC`
        : Prisma.sql`ORDER BY e."startsAt" ASC, e."createdAt" DESC`;

      const whereSql = Prisma.join(conditions, ' AND ');
      const hits = await database.$queryRaw<
        {
          id: string;
          latitude: number;
          longitude: number;
          distanceKm: number | null;
        }[]
      >(
        Prisma.sql`
          SELECT
            e.id::text AS id,
            ST_Y(e.location::geometry) AS latitude,
            ST_X(e.location::geometry) AS longitude,
            ${distanceSelect}
          FROM events e
          INNER JOIN event_categories c ON c.id = e."categoryId"
          WHERE ${whereSql}
          ${orderClause}
          LIMIT ${query.limit}
        `,
      );

      if (hits.length === 0) return [];
      const ids = hits.map((h) => h.id);
      const rows = await database.event.findMany({
        where: { id: { in: ids } },
        include: {
          ...eventInclude,
          _count: { select: { favourites: true } },
        },
      });
      const rowById = new Map(rows.map((r) => [r.id, r]));

      const favSet = new Set<string>();
      if (query.viewerUserId) {
        const favs = await database.eventFavourite.findMany({
          where: { userId: query.viewerUserId, eventId: { in: ids } },
          select: { eventId: true },
        });
        for (const f of favs) favSet.add(f.eventId);
      }

      const results: DiscoveredStoredEvent[] = [];
      for (const hit of hits) {
        const row = rowById.get(hit.id);
        if (!row) continue;
        results.push({
          event: mapEventRow(row, {
            latitude: Number(hit.latitude),
            longitude: Number(hit.longitude),
          }),
          distanceKm:
            hit.distanceKm === null ? null : Number(hit.distanceKm.toFixed(2)),
          isFavourited: favSet.has(hit.id),
          favouriteCount: row._count.favourites,
        });
      }
      return results;
    },

    async getFavouriteStatus(eventId, userId) {
      const [count, existing] = await Promise.all([
        database.eventFavourite.count({ where: { eventId } }),
        userId
          ? database.eventFavourite.findUnique({
              where: { userId_eventId: { userId, eventId } },
              select: { id: true },
            })
          : Promise.resolve(null),
      ]);
      return {
        isFavourited: Boolean(existing),
        favouriteCount: count,
      };
    },

    async addFavourite(eventId, userId) {
      await database.eventFavourite.upsert({
        where: { userId_eventId: { userId, eventId } },
        create: { eventId, userId },
        update: {},
      });
      return database.eventFavourite.count({ where: { eventId } });
    },

    async removeFavourite(eventId, userId) {
      await database.eventFavourite.deleteMany({
        where: { eventId, userId },
      });
      return database.eventFavourite.count({ where: { eventId } });
    },

    async listFavouriteEvents(userId) {
      const favs = await database.eventFavourite.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: {
          event: {
            include: {
              ...eventInclude,
              _count: { select: { favourites: true } },
            },
          },
        },
      });
      const eventIds = favs.map((f) => f.eventId);
      const coordsMap = await fetchCoordinatesMap(database, eventIds);
      return favs.map((f) => ({
        event: mapEventRow(
          f.event,
          coordsMap.get(f.eventId) ?? { latitude: 0, longitude: 0 },
        ),
        distanceKm: null,
        isFavourited: true,
        favouriteCount: f.event._count.favourites,
      }));
    },

    async recordEventView(eventId, viewerHash) {
      const now = new Date();
      const day = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
      );
      await database.eventView.upsert({
        where: {
          eventId_viewerHash_day: { eventId, viewerHash, day },
        },
        create: { eventId, viewerHash, day },
        update: {},
      });
    },

    async updateAvailability(input) {
      return database.$transaction(async (tx) => {
        const existing = await tx.event.findUnique({
          where: { id: input.eventId },
          select: { id: true },
        });
        if (!existing) return null;

        const now = new Date();
        const updatedEvent = await tx.event.update({
          where: { id: input.eventId },
          data: {
            availability: input.availability,
            remainingServings: input.remainingServings,
            availabilityUpdatedAt: now,
          },
          include: eventInclude,
        });

        const log = await tx.eventAvailabilityUpdate.create({
          data: {
            eventId: input.eventId,
            actorId: input.actorId,
            availability: input.availability,
            remainingServings: input.remainingServings,
          },
          include: {
            actor: { include: { profile: true } },
          },
        });

        const coordsMap = await fetchCoordinatesMap(tx, [input.eventId]);
        return {
          event: mapEventRow(
            updatedEvent,
            coordsMap.get(input.eventId) ?? { latitude: 0, longitude: 0 },
          ),
          update: {
            id: log.id,
            eventId: log.eventId,
            actorId: log.actorId,
            actorName: log.actor.profile?.displayName ?? 'Organiser',
            availability: log.availability,
            remainingServings: log.remainingServings,
            createdAt: log.createdAt.toISOString(),
          },
        };
      });
    },

    async findRecentVisitorReport(eventId, userId, since) {
      return database.eventVisitorReport.findFirst({
        where: {
          eventId,
          userId,
          createdAt: { gte: since },
        },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
    },

    async createVisitorReport(input) {
      const row = await database.eventVisitorReport.create({
        data: {
          eventId: input.eventId,
          userId: input.userId,
          availability: input.availability,
        },
        include: {
          user: { include: { profile: true } },
        },
      });
      return {
        id: row.id,
        eventId: row.eventId,
        userId: row.userId,
        reporterName: row.user.profile?.displayName ?? 'Community visitor',
        availability: row.availability,
        createdAt: row.createdAt.toISOString(),
      };
    },

    async listAvailabilityFeed(eventId) {
      const [updates, reports] = await Promise.all([
        database.eventAvailabilityUpdate.findMany({
          where: { eventId },
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { actor: { include: { profile: true } } },
        }),
        database.eventVisitorReport.findMany({
          where: { eventId },
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { user: { include: { profile: true } } },
        }),
      ]);

      return {
        updates: updates.map((u) => ({
          id: u.id,
          eventId: u.eventId,
          actorId: u.actorId,
          actorName: u.actor.profile?.displayName ?? 'Organiser',
          availability: u.availability,
          remainingServings: u.remainingServings,
          createdAt: u.createdAt.toISOString(),
        })),
        visitorReports: reports.map((r) => ({
          id: r.id,
          eventId: r.eventId,
          userId: r.userId,
          reporterName: r.user.profile?.displayName ?? 'Community visitor',
          availability: r.availability,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },

    async updateEvent(eventId, input) {
      return database.$transaction(async (tx) => {
        const existing = await tx.event.findUnique({
          where: { id: eventId },
          select: { id: true },
        });
        if (!existing) return null;

        await tx.event.update({
          where: { id: eventId },
          data: {
            ...(input.categoryId !== undefined
              ? { categoryId: input.categoryId }
              : {}),
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.description !== undefined
              ? { description: input.description }
              : {}),
            ...(input.address !== undefined ? { address: input.address } : {}),
            ...(input.city !== undefined ? { city: input.city } : {}),
            ...(input.state !== undefined ? { state: input.state } : {}),
            ...(input.postalCode !== undefined
              ? { postalCode: input.postalCode }
              : {}),
            ...(input.startsAt !== undefined
              ? { startsAt: input.startsAt }
              : {}),
            ...(input.endsAt !== undefined ? { endsAt: input.endsAt } : {}),
            ...(input.timezone !== undefined
              ? { timezone: input.timezone }
              : {}),
            ...(input.diet !== undefined ? { diet: input.diet } : {}),
            ...(input.estimatedServings !== undefined
              ? { estimatedServings: input.estimatedServings }
              : {}),
            ...(input.remainingServings !== undefined
              ? { remainingServings: input.remainingServings }
              : {}),
            ...(input.availability !== undefined
              ? { availability: input.availability }
              : {}),
            ...(input.availabilityUpdatedAt !== undefined
              ? { availabilityUpdatedAt: input.availabilityUpdatedAt }
              : {}),
            ...(input.contactPhone !== undefined
              ? { contactPhone: input.contactPhone }
              : {}),
          },
        });

        if (input.latitude !== undefined && input.longitude !== undefined) {
          await tx.$executeRaw`
            UPDATE events
            SET location = ST_SetSRID(ST_MakePoint(${input.longitude}, ${input.latitude}), 4326)::geography,
                "updatedAt" = NOW()
            WHERE id = ${eventId}::uuid
          `;
        }

        if (input.foodItems !== undefined) {
          await replaceFoodItems(tx, eventId, input.foodItems);
        }

        const updated = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          include: eventInclude,
        });
        const coordsMap = await fetchCoordinatesMap(tx, [eventId]);
        return mapEventRow(
          updated,
          coordsMap.get(eventId) ?? { latitude: 0, longitude: 0 },
        );
      });
    },

    async updateEventStatus(eventId, status, availability) {
      return database.$transaction(async (tx) => {
        const existing = await tx.event.findUnique({
          where: { id: eventId },
          select: { id: true },
        });
        if (!existing) return null;

        const updated = await tx.event.update({
          where: { id: eventId },
          data: {
            status,
            ...(availability ? { availability } : {}),
          },
          include: eventInclude,
        });
        const coordsMap = await fetchCoordinatesMap(tx, [eventId]);
        return mapEventRow(
          updated,
          coordsMap.get(eventId) ?? { latitude: 0, longitude: 0 },
        );
      });
    },

    async addEventImage(input) {
      const row = await database.eventImage.create({
        data: {
          eventId: input.eventId,
          storageKey: input.storageKey,
          altText: input.altText,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          sortOrder: input.sortOrder,
        },
      });
      return mapImageRow(input.eventId, row);
    },

    async findEventImage(eventId, imageId) {
      const row = await database.eventImage.findFirst({
        where: { id: imageId, eventId },
      });
      return row ? mapImageRow(eventId, row) : null;
    },

    async deleteEventImage(eventId, imageId) {
      const row = await database.eventImage.findFirst({
        where: { id: imageId, eventId },
      });
      if (!row) return null;
      await database.eventImage.delete({ where: { id: row.id } });
      return mapImageRow(eventId, row);
    },
  };
}
