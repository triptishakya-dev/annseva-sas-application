import { createHash, randomUUID } from 'node:crypto';
import {
  ALLOWED_EVENT_IMAGE_MIME_TYPES,
  isAvailabilityFresh,
  isEventAvailabilityLive,
  MAX_EVENT_IMAGE_BYTES,
  MAX_EVENT_IMAGES,
  type AvailabilityUpdateRecord,
  type CreateEventInput,
  type DiscoveredEvent,
  type DiscoverEventsQuery,
  type EventAvailabilityFeed,
  type EventCategory,
  type EventImage,
  type EventRecord,
  type RoleName,
  type UpdateAvailabilityInput,
  type UpdateEventInput,
  type VisitorConfirmationInput,
  type VisitorReportRecord,
} from '@annaconnect/shared';
import { AppError } from '../errors';
import type {
  DiscoveredStoredEvent,
  EventStore,
  StoredEventImage,
  StoredEventRecord,
} from './event-store';
import { createNoopRealtimeHub, type RealtimeHub } from './realtime';
import {
  detectImageMimeType,
  extensionForImageMime,
  type StorageService,
} from './storage';

export class EventError extends AppError {}

export type EventActor = {
  userId: string;
  roles: RoleName[];
};

function toPublicImage(img: StoredEventImage): EventImage {
  return {
    id: img.id,
    altText: img.altText,
    mimeType: img.mimeType,
    sizeBytes: img.sizeBytes,
    sortOrder: img.sortOrder,
    url: img.url,
  };
}

function toPublicEvent(event: StoredEventRecord): EventRecord {
  const { organiserUserId: _ignored, images, ...rest } = event;
  void _ignored;
  return {
    ...rest,
    images: images.map(toPublicImage),
  };
}

function toPublicDiscoveredEvent(entry: DiscoveredStoredEvent): DiscoveredEvent {
  return {
    ...toPublicEvent(entry.event),
    distanceKm: entry.distanceKm,
    isFavourited: entry.isFavourited,
    favouriteCount: entry.favouriteCount,
  };
}

function computeAvailability(
  remainingServings: number,
  estimatedServings: number,
): 'AVAILABLE' | 'LIMITED' | 'FINISHED' {
  if (remainingServings <= 0) return 'FINISHED';
  if (remainingServings <= Math.max(1, Math.floor(estimatedServings * 0.2))) {
    return 'LIMITED';
  }
  return 'AVAILABLE';
}

function canManageEvent(event: StoredEventRecord, actor: EventActor): boolean {
  return (
    event.organiserUserId === actor.userId || actor.roles.includes('ADMIN')
  );
}

export type EventNotificationHooks = {
  notifyNearbyEvent(input: {
    eventId: string;
    title: string;
    city: string;
  }): Promise<void>;
  notifyAvailabilityChanged(input: {
    eventId: string;
    title: string;
    availability: string;
    remainingServings: number;
  }): Promise<void>;
  notifyEventCancelled(input: {
    eventId: string;
    title: string;
  }): Promise<void>;
};

export type EventService = ReturnType<typeof createEventService>;

/** Create event lifecycle, menu, availability, and private S3 image service. */
export function createEventService(options: {
  store: EventStore;
  storage: StorageService;
  realtime?: RealtimeHub;
  notifications?: EventNotificationHooks;
}) {
  const realtime = options.realtime ?? createNoopRealtimeHub();
  async function findOwnedEvent(
    eventId: string,
    actor: EventActor,
    allowLocked = false,
  ): Promise<StoredEventRecord> {
    const event = await options.store.findEventById(eventId);
    if (!event) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    if (!canManageEvent(event, actor)) {
      throw new EventError(
        403,
        'FORBIDDEN',
        'You do not have permission to manage this event.',
      );
    }
    if (
      !allowLocked &&
      (event.status === 'CANCELLED' || event.status === 'COMPLETED')
    ) {
      throw new EventError(
        409,
        'EVENT_LOCKED',
        `Cannot modify an event with status ${event.status}.`,
      );
    }
    return event;
  }

  async function listCategories(): Promise<EventCategory[]> {
    return options.store.listCategories();
  }

  async function createEvent(
    actor: EventActor,
    input: CreateEventInput,
  ): Promise<EventRecord> {
    const organiser = await options.store.findOrganiserByUserId(actor.userId);
    if (!organiser) {
      throw new EventError(
        403,
        'ORGANISER_REQUIRED',
        'An organiser profile is required to create events.',
      );
    }

    const category = await options.store.findCategoryBySlug(input.categorySlug);
    if (!category) {
      throw new EventError(
        400,
        'INVALID_CATEGORY',
        'Selected event category does not exist.',
      );
    }

    const remainingServings =
      input.remainingServings ?? input.estimatedServings;
    const now = new Date();
    const created = await options.store.createEvent({
      organiserId: organiser.id,
      categoryId: category.id,
      title: input.title,
      description: input.description,
      address: input.address,
      city: input.city,
      state: input.state,
      postalCode: input.postalCode,
      latitude: input.latitude,
      longitude: input.longitude,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      timezone: input.timezone,
      diet: input.diet,
      estimatedServings: input.estimatedServings,
      remainingServings,
      availability: computeAvailability(
        remainingServings,
        input.estimatedServings,
      ),
      availabilityUpdatedAt: now,
      status: input.publishNow ? 'PUBLISHED' : 'DRAFT',
      contactPhone: input.contactPhone ?? null,
      foodItems: input.foodItems,
    });

    if (created.status === 'PUBLISHED') {
      void options.notifications
        ?.notifyNearbyEvent({
          eventId: created.id,
          title: created.title,
          city: created.city,
        })
        .catch(() => undefined);
    }

    return toPublicEvent(created);
  }

  async function listMyEvents(actor: EventActor): Promise<EventRecord[]> {
    const events = await options.store.listEventsByOrganiserUserId(actor.userId);
    return events.map(toPublicEvent);
  }

  async function getEvent(
    eventId: string,
    actor?: EventActor,
    viewerKey?: string,
  ): Promise<DiscoveredEvent> {
    const event = await options.store.findEventById(eventId);
    if (!event) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    const isPublic =
      event.status === 'PUBLISHED' || event.status === 'COMPLETED';
    if (!isPublic && (!actor || !canManageEvent(event, actor))) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }

    if (isPublic && (actor?.userId || viewerKey)) {
      const hashInput = actor?.userId
        ? `user:${actor.userId}`
        : `anon:${viewerKey}`;
      const viewerHash = createHash('sha256').update(hashInput).digest('hex');
      await options.store
        .recordEventView(eventId, viewerHash)
        .catch(() => undefined);
    }

    const fav = await options.store.getFavouriteStatus(eventId, actor?.userId);
    return {
      ...toPublicEvent(event),
      distanceKm: null,
      isFavourited: fav.isFavourited,
      favouriteCount: fav.favouriteCount,
    };
  }

  async function discoverEvents(
    query: DiscoverEventsQuery,
    actor?: EventActor,
  ): Promise<DiscoveredEvent[]> {
    const rows = await options.store.discoverEvents({
      ...query,
      viewerUserId: actor?.userId,
    });
    return rows.map(toPublicDiscoveredEvent);
  }

  async function favouriteEvent(
    eventId: string,
    actor: EventActor,
  ): Promise<{ isFavourited: true; favouriteCount: number }> {
    const event = await options.store.findEventById(eventId);
    if (!event) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    const isPublic =
      event.status === 'PUBLISHED' || event.status === 'COMPLETED';
    if (!isPublic && !canManageEvent(event, actor)) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    const favouriteCount = await options.store.addFavourite(
      eventId,
      actor.userId,
    );
    return { isFavourited: true, favouriteCount };
  }

  async function unfavouriteEvent(
    eventId: string,
    actor: EventActor,
  ): Promise<{ isFavourited: false; favouriteCount: number }> {
    const event = await options.store.findEventById(eventId);
    if (!event) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    const favouriteCount = await options.store.removeFavourite(
      eventId,
      actor.userId,
    );
    return { isFavourited: false, favouriteCount };
  }

  async function listFavourites(actor: EventActor): Promise<DiscoveredEvent[]> {
    const rows = await options.store.listFavouriteEvents(actor.userId);
    return rows.map(toPublicDiscoveredEvent);
  }

  async function getAvailabilityFeed(
    eventId: string,
    actor?: EventActor,
  ): Promise<EventAvailabilityFeed> {
    const event = await options.store.findEventById(eventId);
    if (!event) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    const isPublic =
      event.status === 'PUBLISHED' || event.status === 'COMPLETED';
    if (!isPublic && (!actor || !canManageEvent(event, actor))) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }

    const feed = await options.store.listAvailabilityFeed(eventId);
    const now = new Date();
    const recentVisitorSummary = {
      available: 0,
      limited: 0,
      finished: 0,
      total: 0,
    };

    for (const report of feed.visitorReports) {
      if (!isAvailabilityFresh(new Date(report.createdAt), now)) continue;
      recentVisitorSummary.total += 1;
      if (report.availability === 'AVAILABLE') recentVisitorSummary.available += 1;
      else if (report.availability === 'LIMITED') recentVisitorSummary.limited += 1;
      else if (report.availability === 'FINISHED') recentVisitorSummary.finished += 1;
    }

    return {
      eventId: event.id,
      availability: event.availability,
      remainingServings: event.remainingServings,
      estimatedServings: event.estimatedServings,
      availabilityUpdatedAt: event.availabilityUpdatedAt,
      isFresh: isEventAvailabilityLive({
        status: event.status,
        endsAt: new Date(event.endsAt),
        updatedAt: event.availabilityUpdatedAt
          ? new Date(event.availabilityUpdatedAt)
          : null,
        now,
      }),
      updates: feed.updates,
      visitorReports: feed.visitorReports,
      recentVisitorSummary,
    };
  }

  async function updateAvailability(
    eventId: string,
    actor: EventActor,
    input: UpdateAvailabilityInput,
  ): Promise<{ event: EventRecord; update: AvailabilityUpdateRecord }> {
    const existing = await findOwnedEvent(eventId, actor);
    if (input.remainingServings > existing.estimatedServings) {
      throw new EventError(
        400,
        'VALIDATION_ERROR',
        'Remaining servings cannot exceed estimated servings.',
      );
    }

    const result = await options.store.updateAvailability({
      eventId,
      actorId: actor.userId,
      availability: input.availability,
      remainingServings: input.remainingServings,
    });
    if (!result) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }

    const publicEvent = toPublicEvent(result.event);
    realtime.emitAvailabilityUpdated({
      eventId: publicEvent.id,
      availability: publicEvent.availability,
      remainingServings: publicEvent.remainingServings,
      availabilityUpdatedAt:
        publicEvent.availabilityUpdatedAt ?? new Date().toISOString(),
    });
    void options.notifications
      ?.notifyAvailabilityChanged({
        eventId: publicEvent.id,
        title: publicEvent.title,
        availability: publicEvent.availability,
        remainingServings: publicEvent.remainingServings,
      })
      .catch(() => undefined);
    return { event: publicEvent, update: result.update };
  }

  async function submitVisitorConfirmation(
    eventId: string,
    actor: EventActor,
    input: VisitorConfirmationInput,
  ): Promise<VisitorReportRecord> {
    const event = await options.store.findEventById(eventId);
    if (!event || event.status !== 'PUBLISHED') {
      throw new EventError(
        404,
        'EVENT_NOT_FOUND',
        'Published event not found.',
      );
    }

    const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000);
    const recent = await options.store.findRecentVisitorReport(
      eventId,
      actor.userId,
      fiveMinutesAgo,
    );
    if (recent) {
      throw new EventError(
        429,
        'CONFIRMATION_COOLDOWN',
        'You recently submitted a confirmation for this event. Please wait a few minutes before submitting another.',
      );
    }

    const report = await options.store.createVisitorReport({
      eventId,
      userId: actor.userId,
      availability: input.availability,
    });
    realtime.emitVisitorReportAdded({ eventId, report });
    return report;
  }

  async function updateEvent(
    eventId: string,
    actor: EventActor,
    input: UpdateEventInput,
  ): Promise<EventRecord> {
    const existing = await findOwnedEvent(eventId, actor);

    const hasLat = input.latitude !== undefined;
    const hasLon = input.longitude !== undefined;
    if (hasLat !== hasLon) {
      throw new EventError(
        400,
        'VALIDATION_ERROR',
        'Latitude and longitude must be updated together.',
      );
    }

    let categoryId: string | undefined;
    if (input.categorySlug !== undefined) {
      const category = await options.store.findCategoryBySlug(
        input.categorySlug,
      );
      if (!category) {
        throw new EventError(
          400,
          'INVALID_CATEGORY',
          'Selected event category does not exist.',
        );
      }
      categoryId = category.id;
    }

    const nextStartsAt = input.startsAt
      ? new Date(input.startsAt)
      : new Date(existing.startsAt);
    const nextEndsAt = input.endsAt
      ? new Date(input.endsAt)
      : new Date(existing.endsAt);
    if (nextEndsAt.getTime() <= nextStartsAt.getTime()) {
      throw new EventError(
        400,
        'VALIDATION_ERROR',
        'End time must be after start time.',
      );
    }

    const nextEstimated =
      input.estimatedServings ?? existing.estimatedServings;
    const nextRemaining =
      input.remainingServings ?? existing.remainingServings;
    if (nextRemaining > nextEstimated) {
      throw new EventError(
        400,
        'VALIDATION_ERROR',
        'Remaining servings cannot exceed estimated servings.',
      );
    }

    const servingsChanged =
      input.estimatedServings !== undefined ||
      input.remainingServings !== undefined;

    const updated = await options.store.updateEvent(eventId, {
      ...(categoryId ? { categoryId } : {}),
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
      ...(hasLat && hasLon
        ? { latitude: input.latitude, longitude: input.longitude }
        : {}),
      ...(input.startsAt !== undefined ? { startsAt: nextStartsAt } : {}),
      ...(input.endsAt !== undefined ? { endsAt: nextEndsAt } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.diet !== undefined ? { diet: input.diet } : {}),
      ...(input.estimatedServings !== undefined
        ? { estimatedServings: input.estimatedServings }
        : {}),
      ...(input.remainingServings !== undefined
        ? { remainingServings: input.remainingServings }
        : {}),
      ...(servingsChanged
        ? {
            availability: computeAvailability(nextRemaining, nextEstimated),
            availabilityUpdatedAt: new Date(),
          }
        : {}),
      ...(input.contactPhone !== undefined
        ? { contactPhone: input.contactPhone }
        : {}),
      ...(input.foodItems !== undefined ? { foodItems: input.foodItems } : {}),
    });

    if (!updated) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    return toPublicEvent(updated);
  }

  async function publishEvent(
    eventId: string,
    actor: EventActor,
  ): Promise<EventRecord> {
    const existing = await findOwnedEvent(eventId, actor);
    if (existing.status === 'PUBLISHED') {
      return toPublicEvent(existing);
    }
    if (existing.foodItems.length === 0) {
      throw new EventError(
        400,
        'MENU_REQUIRED',
        'Add at least one food item before publishing.',
      );
    }
    const updated = await options.store.updateEventStatus(eventId, 'PUBLISHED');
    if (!updated) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    void options.notifications
      ?.notifyNearbyEvent({
        eventId: updated.id,
        title: updated.title,
        city: updated.city,
      })
      .catch(() => undefined);
    return toPublicEvent(updated);
  }

  async function cancelEvent(
    eventId: string,
    actor: EventActor,
  ): Promise<EventRecord> {
    const existing = await findOwnedEvent(eventId, actor, true);
    if (existing.status === 'COMPLETED') {
      throw new EventError(
        409,
        'EVENT_LOCKED',
        'Completed events cannot be cancelled.',
      );
    }
    if (existing.status === 'CANCELLED') {
      return toPublicEvent(existing);
    }
    const updated = await options.store.updateEventStatus(
      eventId,
      'CANCELLED',
      'COMPLETED',
    );
    if (!updated) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    void options.notifications
      ?.notifyEventCancelled({
        eventId: updated.id,
        title: updated.title,
      })
      .catch(() => undefined);
    return toPublicEvent(updated);
  }

  async function uploadImage(
    eventId: string,
    actor: EventActor,
    input: {
      buffer: Buffer;
      declaredMimeType: string;
      altText?: string;
    },
  ): Promise<EventImage> {
    const event = await findOwnedEvent(eventId, actor);
    if (event.images.length >= MAX_EVENT_IMAGES) {
      throw new EventError(
        400,
        'IMAGE_LIMIT_REACHED',
        `At most ${MAX_EVENT_IMAGES} images can be attached to an event.`,
      );
    }

    if (input.buffer.length === 0) {
      throw new EventError(
        400,
        'INVALID_IMAGE',
        'Uploaded image cannot be empty.',
      );
    }
    if (input.buffer.length > MAX_EVENT_IMAGE_BYTES) {
      throw new EventError(
        413,
        'IMAGE_TOO_LARGE',
        'Image size must not exceed 5 MB.',
      );
    }

    const normalizedMime = input.declaredMimeType.split(';')[0]?.trim().toLowerCase();
    if (
      !normalizedMime ||
      !ALLOWED_EVENT_IMAGE_MIME_TYPES.includes(
        normalizedMime as (typeof ALLOWED_EVENT_IMAGE_MIME_TYPES)[number],
      )
    ) {
      throw new EventError(
        400,
        'INVALID_IMAGE_TYPE',
        'Only JPEG, PNG, and WebP images are supported.',
      );
    }

    const detectedMime = detectImageMimeType(input.buffer);
    if (!detectedMime || detectedMime !== normalizedMime) {
      throw new EventError(
        400,
        'INVALID_IMAGE',
        'Image file contents do not match the declared image format.',
      );
    }

    const altText =
      input.altText?.trim().slice(0, 240) || `${event.title} photo`;
    const storageKey = `events/${eventId}/${randomUUID()}.${extensionForImageMime(detectedMime)}`;

    await options.storage.putObject({
      key: storageKey,
      body: input.buffer,
      contentType: detectedMime,
    });

    try {
      const created = await options.store.addEventImage({
        eventId,
        storageKey,
        altText,
        mimeType: detectedMime,
        sizeBytes: input.buffer.length,
        sortOrder: event.images.length,
      });
      return toPublicImage(created);
    } catch (error) {
      await options.storage.deleteObject(storageKey).catch(() => undefined);
      throw error;
    }
  }

  async function getImage(
    eventId: string,
    imageId: string,
    actor?: EventActor,
  ): Promise<{ body: Buffer; mimeType: string }> {
    const event = await options.store.findEventById(eventId);
    if (!event) {
      throw new EventError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    const isPublic =
      event.status === 'PUBLISHED' || event.status === 'COMPLETED';
    if (!isPublic && (!actor || !canManageEvent(event, actor))) {
      throw new EventError(404, 'IMAGE_NOT_FOUND', 'Image not found.');
    }
    const image = await options.store.findEventImage(eventId, imageId);
    if (!image) {
      throw new EventError(404, 'IMAGE_NOT_FOUND', 'Image not found.');
    }
    const stored = await options.storage.getObject(image.storageKey);
    if (!stored) {
      throw new EventError(404, 'IMAGE_NOT_FOUND', 'Image file not found.');
    }
    return { body: stored.body, mimeType: image.mimeType };
  }

  async function deleteImage(
    eventId: string,
    imageId: string,
    actor: EventActor,
  ): Promise<void> {
    await findOwnedEvent(eventId, actor);
    const deleted = await options.store.deleteEventImage(eventId, imageId);
    if (!deleted) {
      throw new EventError(404, 'IMAGE_NOT_FOUND', 'Image not found.');
    }
    await options.storage.deleteObject(deleted.storageKey).catch(() => undefined);
  }

  return {
    listCategories,
    discoverEvents,
    createEvent,
    listMyEvents,
    getEvent,
    getAvailabilityFeed,
    updateAvailability,
    submitVisitorConfirmation,
    favouriteEvent,
    unfavouriteEvent,
    listFavourites,
    updateEvent,
    publishEvent,
    cancelEvent,
    uploadImage,
    getImage,
    deleteImage,
  };
}
