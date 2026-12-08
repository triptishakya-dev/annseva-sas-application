import type {
  CreateEventInput,
  EventCategory,
  EventImage,
  EventRecord,
  UpdateEventInput,
} from '@annaconnect/shared';

function normalizeEventImageUrl(eventId: string, imageId: string): string {
  return `/api/events/${eventId}/images/${imageId}`;
}

function mapEventForWeb(event: EventRecord): EventRecord {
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

export async function fetchEventById(id: string): Promise<EventRecord> {
  const res = await fetch(`/api/events/${id}`, { cache: 'no-store' });
  const data = await readApiResponse<{ event: EventRecord }>(res);
  return mapEventForWeb(data.event);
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
