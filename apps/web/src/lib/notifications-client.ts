import type {
  DeviceTokenRecord,
  NotificationPreference,
  NotificationRecord,
  RegisterDeviceTokenInput,
  UpdateNotificationPreferenceInput,
} from '@annaconnect/shared';

async function readData<T>(response: Response): Promise<T> {
  const body = (await response.json()) as {
    data?: T;
    error?: { message?: string };
  };
  if (!response.ok || body.data === undefined) {
    throw new Error(body.error?.message || 'Request failed.');
  }
  return body.data;
}

export async function fetchNotifications(unreadOnly = false): Promise<{
  notifications: NotificationRecord[];
  unreadCount: number;
}> {
  const qs = unreadOnly ? '?unreadOnly=true' : '';
  const res = await fetch(`/api/notifications${qs}`, { cache: 'no-store' });
  return readData<{
    notifications: NotificationRecord[];
    unreadCount: number;
  }>(res);
}

export async function markNotificationRead(
  id: string,
): Promise<NotificationRecord> {
  const res = await fetch(`/api/notifications/${id}/read`, { method: 'POST' });
  const data = await readData<{ notification: NotificationRecord }>(res);
  return data.notification;
}

export async function markAllNotificationsRead(): Promise<number> {
  const res = await fetch('/api/notifications/read-all', { method: 'POST' });
  const data = await readData<{ markedCount: number }>(res);
  return data.markedCount;
}

export async function fetchNotificationPreferences(): Promise<NotificationPreference> {
  const res = await fetch('/api/notifications/preferences', {
    cache: 'no-store',
  });
  const data = await readData<{ preferences: NotificationPreference }>(res);
  return data.preferences;
}

export async function updateNotificationPreferences(
  input: UpdateNotificationPreferenceInput,
): Promise<NotificationPreference> {
  const res = await fetch('/api/notifications/preferences', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readData<{ preferences: NotificationPreference }>(res);
  return data.preferences;
}

export async function fetchDeviceTokens(): Promise<DeviceTokenRecord[]> {
  const res = await fetch('/api/notifications/devices', { cache: 'no-store' });
  const data = await readData<{ devices: DeviceTokenRecord[] }>(res);
  return data.devices;
}

export async function registerDeviceTokenRequest(
  input: RegisterDeviceTokenInput,
): Promise<DeviceTokenRecord> {
  const res = await fetch('/api/notifications/devices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readData<{ device: DeviceTokenRecord }>(res);
  return data.device;
}

export async function deleteDeviceTokenRequest(id: string): Promise<void> {
  const res = await fetch(`/api/notifications/devices/${id}`, {
    method: 'DELETE',
  });
  await readData<{ deleted: boolean }>(res);
}
