import { randomUUID } from 'node:crypto';
import { database, Prisma } from '@annaconnect/database';
import type {
  Diet,
  EventCategory,
  EventFoodItemInput,
  EventImage,
  EventRecord,
  EventStatus,
  VerificationStatus,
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

export interface EventStore {
  listCategories(): Promise<EventCategory[]>;
  findCategoryBySlug(slug: string): Promise<EventCategory | null>;
  findOrganiserByUserId(userId: string): Promise<OrganiserSummary | null>;
  createEvent(input: CreateEventStoreInput): Promise<StoredEventRecord>;
  findEventById(eventId: string): Promise<StoredEventRecord | null>;
  listEventsByOrganiserUserId(userId: string): Promise<StoredEventRecord[]>;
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
