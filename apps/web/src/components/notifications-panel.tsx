'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { NotificationPreference } from '@annaconnect/shared';
import { fetchCurrentUser } from '@/lib/auth-client';
import {
  deleteDeviceTokenRequest,
  fetchDeviceTokens,
  fetchNotificationPreferences,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  registerDeviceTokenRequest,
  updateNotificationPreferences,
} from '@/lib/notifications-client';

export function NotificationsPanel() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <NotificationsContent />
    </QueryClientProvider>
  );
}

function NotificationsContent() {
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deviceToken, setDeviceToken] = useState('');
  const [platform, setPlatform] = useState<'web' | 'android' | 'ios'>('web');

  const userQuery = useQuery({
    queryKey: ['notif-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const isAuthed = Boolean(userQuery.data);

  const inboxQuery = useQuery({
    queryKey: ['notifications-list', unreadOnly],
    queryFn: () => fetchNotifications(unreadOnly),
    enabled: isAuthed,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const prefsQuery = useQuery({
    queryKey: ['notifications-prefs'],
    queryFn: fetchNotificationPreferences,
    enabled: isAuthed,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const devicesQuery = useQuery({
    queryKey: ['notifications-devices'],
    queryFn: fetchDeviceTokens,
    enabled: isAuthed,
    retry: false,
    refetchOnWindowFocus: false,
  });

  async function handleMarkRead(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await markNotificationRead(id);
      await queryClient.invalidateQueries({ queryKey: ['notifications-list'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark read.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    setBusyId('all');
    setError(null);
    try {
      await markAllNotificationsRead();
      await queryClient.invalidateQueries({ queryKey: ['notifications-list'] });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to mark all as read.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRegisterDevice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusyId('device');
    try {
      await registerDeviceTokenRequest({
        token: deviceToken.trim(),
        platform,
      });
      setDeviceToken('');
      setNotice('Device token registered.');
      await queryClient.invalidateQueries({
        queryKey: ['notifications-devices'],
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to register device.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveDevice(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await deleteDeviceTokenRequest(id);
      await queryClient.invalidateQueries({
        queryKey: ['notifications-devices'],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove device.');
    } finally {
      setBusyId(null);
    }
  }

  if (userQuery.isPending) {
    return (
      <section className="auth-card" aria-busy="true">
        <p>Loading notifications…</p>
      </section>
    );
  }

  if (!userQuery.data) {
    return (
      <section className="auth-card">
        <h2>Sign in required</h2>
        <p>Sign in to view notifications and manage alert preferences.</p>
        <Link
          href="/login?next=/notifications"
          className="primary auth-submit"
        >
          Sign in
        </Link>
      </section>
    );
  }

  const inbox = inboxQuery.data;
  const prefs = prefsQuery.data;
  const devices = devicesQuery.data ?? [];

  return (
    <div className="manage-stack">
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="auth-notice" role="status">
          {notice}
        </p>
      )}

      <section className="auth-card">
        <div className="account-header">
          <div>
            <h2>Inbox ({inbox?.unreadCount ?? 0} unread)</h2>
          </div>
          <div className="wizard-submit-buttons">
            <label className="inline-check">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
              />
              <span>Unread only</span>
            </label>
            {(inbox?.unreadCount ?? 0) > 0 && (
              <button
                type="button"
                className="nav-cta"
                disabled={busyId === 'all'}
                onClick={() => void handleMarkAllRead()}
              >
                Mark all read
              </button>
            )}
          </div>
        </div>

        {inboxQuery.isPending ? (
          <p className="quiet">Loading alerts…</p>
        ) : (inbox?.notifications.length ?? 0) === 0 ? (
          <p className="description">
            No notifications yet. Favourite an event or subscribe to your city
            below to receive updates.
          </p>
        ) : (
          <div className="manage-list">
            {inbox?.notifications.map((n) => (
              <article
                key={n.id}
                className={
                  n.readAt
                    ? 'availability-confirm-box'
                    : 'availability-confirm-box notif-unread'
                }
              >
                <div className="account-header">
                  <div>
                    <strong>{n.title}</strong>
                    <div className="quiet">
                      {n.type} · {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                  {!n.readAt ? (
                    <button
                      type="button"
                      className="nav-cta"
                      disabled={busyId === n.id}
                      onClick={() => void handleMarkRead(n.id)}
                    >
                      Mark read
                    </button>
                  ) : (
                    <span className="role-badge">Read</span>
                  )}
                </div>
                <p className="description">{n.body}</p>
                {n.eventId && (
                  <div>
                    <Link href={`/events/${n.eventId}`} className="nav-cta">
                      View event →
                    </Link>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {prefs && (
        <PreferencesEditor
          key={prefs.updatedAt}
          initial={prefs}
          onSaved={() => {
            setNotice('Notification preferences updated.');
            void queryClient.invalidateQueries({
              queryKey: ['notifications-prefs'],
            });
          }}
          onError={(msg) => setError(msg)}
        />
      )}

      <section className="auth-card">
        <h2>Registered push devices</h2>
        <form
          className="live-manage-bar"
          onSubmit={(e) => void handleRegisterDevice(e)}
        >
          <select
            value={platform}
            onChange={(e) =>
              setPlatform(e.target.value as 'web' | 'android' | 'ios')
            }
          >
            <option value="web">Web</option>
            <option value="android">Android</option>
            <option value="ios">iOS</option>
          </select>
          <input
            type="text"
            required
            minLength={10}
            value={deviceToken}
            onChange={(e) => setDeviceToken(e.target.value)}
            placeholder="Device or Web Push token"
            style={{ flex: 1, minWidth: '220px' }}
          />
          <button
            type="submit"
            className="auth-submit"
            disabled={busyId === 'device'}
          >
            Register device
          </button>
        </form>

        {devices.length === 0 ? (
          <p className="quiet">No devices registered.</p>
        ) : (
          <ul className="timeline-list">
            {devices.map((d) => (
              <li key={d.id} className="account-header">
                <span>
                  <strong>{d.platform}</strong> ·{' '}
                  <code>{d.token.slice(0, 24)}…</code>
                </span>
                <button
                  type="button"
                  className="wizard-danger"
                  disabled={busyId === d.id}
                  onClick={() => void handleRemoveDevice(d.id)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function PreferencesEditor({
  initial,
  onSaved,
  onError,
}: {
  initial: NotificationPreference;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [inApp, setInApp] = useState(initial.inApp);
  const [email, setEmail] = useState(initial.email);
  const [nearbyEvents, setNearbyEvents] = useState(initial.nearbyEvents);
  const [availabilityChanges, setAvailabilityChanges] = useState(
    initial.availabilityChanges,
  );
  const [city, setCity] = useState(initial.city ?? '');
  const [saving, setSaving] = useState(false);

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateNotificationPreferences({
        inApp,
        email,
        nearbyEvents,
        availabilityChanges,
        city: city.trim() || null,
      });
      onSaved();
    } catch (err) {
      onError(
        err instanceof Error ? err.message : 'Unable to save preferences.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="auth-card" onSubmit={(e) => void handleSave(e)}>
      <h2>Alert preferences</h2>
      <div className="auth-fields">
        <label className="inline-check">
          <input
            type="checkbox"
            checked={inApp}
            onChange={(e) => setInApp(e.target.checked)}
          />
          <span>In-app notifications</span>
        </label>
        <label className="inline-check">
          <input
            type="checkbox"
            checked={email}
            onChange={(e) => setEmail(e.target.checked)}
          />
          <span>Email notifications</span>
        </label>
        <label className="inline-check">
          <input
            type="checkbox"
            checked={availabilityChanges}
            onChange={(e) => setAvailabilityChanges(e.target.checked)}
          />
          <span>Availability updates on saved favourite events</span>
        </label>
        <label className="inline-check">
          <input
            type="checkbox"
            checked={nearbyEvents}
            onChange={(e) => setNearbyEvents(e.target.checked)}
          />
          <span>New meal alerts in my city</span>
        </label>
        <label>
          <span>Alert city (for new meal alerts)</span>
          <input
            type="text"
            maxLength={100}
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="New Delhi"
          />
        </label>
      </div>
      <div>
        <button type="submit" className="auth-submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save preferences'}
        </button>
      </div>
    </form>
  );
}
