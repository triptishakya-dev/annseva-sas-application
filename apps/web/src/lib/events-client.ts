import type {
  AvailabilityUpdateRecord,
  CreateEventInput,
  DiscoveredEvent,
  DiscoverEventsQuery,
  EventAvailabilityFeed,
  EventCategory,
  EventImage,
  EventRecord,
  UpdateAvailabilityInput,
  UpdateEventInput,
  VisitorConfirmationInput,
  VisitorReportRecord,
} from '@annaconnect/shared';

function normalizeEventImageUrl(eventId: string, imageId: string): string {
  return `/api/events/${eventId}/images/${imageId}`;
}

function mapEventForWeb<T extends EventRecord>(event: T): T {
  return {
    ...event,
    images: event.images.map((img) => ({
      ...img,
      url: normalizeEventImageUrl(event.id, img.id),
    })),
  };
}

async function readApiResponse<T>(response: Response): Promise<T> {
  const body = (await response.json()) as {
    data?: T;
    error?: { code?: string; message?: string };
  };
  if (!response.ok || body.data === undefined) {
    throw new Error(body.error?.message || 'Request failed.');
  }
  return body.data;
}

export async function fetchEventCategories(): Promise<EventCategory[]> {
  const res = await fetch('/api/events/categories', { cache: 'no-store' });
  const data = await readApiResponse<{ categories: EventCategory[] }>(res);
  return data.categories;
}

export async function fetchMyEvents(): Promise<EventRecord[]> {
  const res = await fetch('/api/events/mine', { cache: 'no-store' });
  const data = await readApiResponse<{ events: EventRecord[] }>(res);
  return data.events.map(mapEventForWeb);
}

export async function fetchEventById(id: string): Promise<DiscoveredEvent> {
  const res = await fetch(`/api/events/${id}`, { cache: 'no-store' });
  const data = await readApiResponse<{ event: DiscoveredEvent }>(res);
  return mapEventForWeb(data.event);
}

export async function discoverEventsRequest(
  params: Partial<DiscoverEventsQuery> = {},
): Promise<DiscoveredEvent[]> {
  const search = new URLSearchParams();
  if (params.q?.trim()) search.set('q', params.q.trim());
  if (params.city?.trim()) search.set('city', params.city.trim());
  if (params.categorySlug) search.set('categorySlug', params.categorySlug);
  if (params.diet) search.set('diet', params.diet);
  if (params.availability) search.set('availability', params.availability);
  if (params.latitude !== undefined && params.longitude !== undefined) {
    search.set('latitude', String(params.latitude));
    search.set('longitude', String(params.longitude));
    if (params.radiusKm !== undefined) {
      search.set('radiusKm', String(params.radiusKm));
    }
  }
  if (params.includeDemo) search.set('includeDemo', 'true');
  if (params.includeCompleted) search.set('includeCompleted', 'true');
  if (params.limit) search.set('limit', String(params.limit));

  const qs = search.toString();
  const res = await fetch(qs ? `/api/events?${qs}` : '/api/events', {
    cache: 'no-store',
  });
  const data = await readApiResponse<{ events: DiscoveredEvent[] }>(res);
  return data.events.map(mapEventForWeb);
}

export async function fetchFavouriteEvents(): Promise<DiscoveredEvent[]> {
  const res = await fetch('/api/events/favourites', { cache: 'no-store' });
  const data = await readApiResponse<{ events: DiscoveredEvent[] }>(res);
  return data.events.map(mapEventForWeb);
}

export async function setEventFavouriteRequest(
  eventId: string,
  favourite: boolean,
): Promise<{ isFavourited: boolean; favouriteCount: number }> {
  const res = await fetch(`/api/events/${eventId}/favourite`, {
    method: favourite ? 'POST' : 'DELETE',
  });
  return readApiResponse<{ isFavourited: boolean; favouriteCount: number }>(res);
}

export async function fetchEventAvailabilityFeed(
  eventId: string,
): Promise<EventAvailabilityFeed> {
  const res = await fetch(`/api/events/${eventId}/availability`, {
    cache: 'no-store',
  });
  return readApiResponse<EventAvailabilityFeed>(res);
}

export async function updateEventAvailabilityRequest(
  eventId: string,
  input: UpdateAvailabilityInput,
): Promise<{ event: EventRecord; update: AvailabilityUpdateRecord }> {
  const res = await fetch(`/api/events/${eventId}/availability`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readApiResponse<{
    event: EventRecord;
    update: AvailabilityUpdateRecord;
  }>(res);
  return { ...data, event: mapEventForWeb(data.event) };
}

export async function submitVisitorConfirmationRequest(
  eventId: string,
  input: VisitorConfirmationInput,
): Promise<VisitorReportRecord> {
  const res = await fetch(`/api/events/${eventId}/confirmations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readApiResponse<{ report: VisitorReportRecord }>(res);
  return data.report;
}

export async function createEventRequest(
  input: CreateEventInput,
): Promise<EventRecord> {
  const res = await fetch('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readApiResponse<{ event: EventRecord }>(res);
  return mapEventForWeb(data.event);
}

export async function updateEventRequest(
  id: string,
  input: UpdateEventInput,
): Promise<EventRecord> {
  const res = await fetch(`/api/events/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readApiResponse<{ event: EventRecord }>(res);
  return mapEventForWeb(data.event);
}

export async function publishEventRequest(id: string): Promise<EventRecord> {
  const res = await fetch(`/api/events/${id}/publish`, { method: 'POST' });
  const data = await readApiResponse<{ event: EventRecord }>(res);
  return mapEventForWeb(data.event);
}

export async function cancelEventRequest(id: string): Promise<EventRecord> {
  const res = await fetch(`/api/events/${id}/cancel`, { method: 'POST' });
  const data = await readApiResponse<{ event: EventRecord }>(res);
  return mapEventForWeb(data.event);
}

export async function uploadEventImageRequest(
  eventId: string,
  file: File,
  altText?: string,
): Promise<EventImage> {
  const formData = new FormData();
  formData.append('file', file);
  if (altText?.trim()) {
    formData.append('altText', altText.trim());
  }
  const res = await fetch(`/api/events/${eventId}/images`, {
    method: 'POST',
    body: formData,
  });
  const data = await readApiResponse<{ image: EventImage }>(res);
  return {
    ...data.image,
    url: normalizeEventImageUrl(eventId, data.image.id),
  };
}

export async function deleteEventImageRequest(
  eventId: string,
  imageId: string,
): Promise<void> {
  const res = await fetch(`/api/events/${eventId}/images/${imageId}`, {
    method: 'DELETE',
  });
  await readApiResponse<{ deleted: boolean }>(res);
}
