'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { fetchCurrentUser } from '@/lib/auth-client';
import {
  cancelEventRequest,
  fetchMyEvents,
  publishEventRequest,
  updateEventAvailabilityRequest,
} from '@/lib/events-client';

export function ManageEventsPanel() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <ManageEventsList />
    </QueryClientProvider>
  );
}

function ManageEventsList() {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [liveDrafts, setLiveDrafts] = useState<
    Record<
      string,
      {
        availability: 'AVAILABLE' | 'LIMITED' | 'FINISHED' | 'COMPLETED';
        remainingServings: string;
      }
    >
  >({});

  const userQuery = useQuery({
    queryKey: ['manage-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const isOrganiser = Boolean(
    userQuery.data?.roles.includes('ORGANISER') ||
      userQuery.data?.roles.includes('ADMIN'),
  );

  const eventsQuery = useQuery({
    queryKey: ['my-events'],
    queryFn: fetchMyEvents,
    enabled: isOrganiser,
    retry: false,
    refetchOnWindowFocus: false,
  });

  async function handlePublish(id: string) {
    setBusyId(id);
    setActionError(null);
    try {
      await publishEventRequest(id);
      await queryClient.invalidateQueries({ queryKey: ['my-events'] });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to publish event.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(id: string) {
    setBusyId(id);
    setActionError(null);
    setActionNotice(null);
    try {
      await cancelEventRequest(id);
      await queryClient.invalidateQueries({ queryKey: ['my-events'] });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to cancel event.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleLiveAvailabilityUpdate(
    id: string,
    defaultAvailability: 'AVAILABLE' | 'LIMITED' | 'FINISHED' | 'COMPLETED',
    defaultServings: number,
  ) {
    const draft = liveDrafts[id] ?? {
      availability: defaultAvailability,
      remainingServings: String(defaultServings),
    };
    const servingsNum = Number(draft.remainingServings);
    if (!Number.isInteger(servingsNum) || servingsNum < 0) {
      setActionError('Remaining servings must be a non-negative whole number.');
      return;
    }
    setBusyId(id);
    setActionError(null);
    setActionNotice(null);
    try {
      await updateEventAvailabilityRequest(id, {
        availability: draft.availability,
        remainingServings: servingsNum,
      });
      await queryClient.invalidateQueries({ queryKey: ['my-events'] });
      setActionNotice('Live availability updated and broadcast to visitors.');
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to update live availability.',
      );
    } finally {
      setBusyId(null);
    }
  }

  if (userQuery.isPending || (isOrganiser && eventsQuery.isPending)) {
    return (
      <section className="auth-card" aria-busy="true">
        <p>Loading your events…</p>
      </section>
    );
  }

  if (!userQuery.data) {
    return (
      <section className="auth-card">
        <h2>Sign in required</h2>
        <p>Sign in with an organiser account to manage your events.</p>
        <Link href="/login?next=/events/manage" className="primary auth-submit">
          Sign in
        </Link>
      </section>
    );
  }

  if (!isOrganiser) {
    return (
      <section className="auth-card">
        <h2>Organiser role required</h2>
        <p>Only Organiser accounts can publish and manage community meals.</p>
        <Link href="/register" className="primary auth-submit">
          Register as organiser
        </Link>
      </section>
    );
  }

  const events = eventsQuery.data ?? [];

  return (
    <div className="manage-stack">
      <div className="manage-toolbar">
        <Link href="/events/new" className="auth-submit">
          + Host new event
        </Link>
      </div>

      {actionError && (
        <p className="auth-error" role="alert">
          {actionError}
        </p>
      )}
      {actionNotice && (
        <p className="auth-notice" role="status">
          {actionNotice}
        </p>
      )}

      {eventsQuery.isError && (
        <p className="auth-error" role="alert">
          {eventsQuery.error instanceof Error
            ? eventsQuery.error.message
            : 'Unable to load your events.'}
        </p>
      )}

      {events.length === 0 ? (
        <section className="auth-card">
          <h2>No events yet</h2>
          <p>
            Create your first Bhandara, Langar, or community meal listing to
            share food with nearby visitors.
          </p>
        </section>
      ) : (
        <div className="manage-list">
          {events.map((ev) => (
            <article key={ev.id} className="auth-card event-manage-card">
              <div className="account-header">
                <div>
                  <p className="eyebrow">
                    <span /> {ev.category.name.toUpperCase()} · {ev.status}
                  </p>
                  <h2>{ev.title}</h2>
                </div>
                <span className="role-badge">{ev.availability}</span>
              </div>

              <p className="description">
                {ev.address}, {ev.city}, {ev.state} {ev.postalCode}
              </p>

              <p className="quiet">
                {new Date(ev.startsAt).toLocaleString()} –{' '}
                {new Date(ev.endsAt).toLocaleString()} ·{' '}
                {ev.remainingServings}/{ev.estimatedServings} servings remaining
              </p>

              <div className="role-list">
                {ev.foodItems.map((fi) => (
                  <span key={fi.id} className="role-badge">
                    {fi.name}
                  </span>
                ))}
              </div>

              {ev.images.length > 0 && (
                <div className="image-grid">
                  {ev.images.map((img) => (
                    <figure key={img.id} className="image-tile">
                      <Image
                        src={img.url}
                        alt={img.altText}
                        width={300}
                        height={220}
                        unoptimized
                      />
                    </figure>
                  ))}
                </div>
              )}

              {ev.status === 'PUBLISHED' && (
                <div className="live-manage-bar">
                  <select
                    aria-label={`Live availability for ${ev.title}`}
                    value={liveDrafts[ev.id]?.availability ?? ev.availability}
                    onChange={(e) =>
                      setLiveDrafts((prev) => ({
                        ...prev,
                        [ev.id]: {
                          availability: e.target.value as
                            | 'AVAILABLE'
                            | 'LIMITED'
                            | 'FINISHED'
                            | 'COMPLETED',
                          remainingServings:
                            prev[ev.id]?.remainingServings ??
                            String(ev.remainingServings),
                        },
                      }))
                    }
                  >
                    <option value="AVAILABLE">Available</option>
                    <option value="LIMITED">Limited</option>
                    <option value="FINISHED">Finished</option>
                    <option value="COMPLETED">Completed</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={ev.estimatedServings}
                    aria-label={`Remaining servings for ${ev.title}`}
                    value={
                      liveDrafts[ev.id]?.remainingServings ??
                      String(ev.remainingServings)
                    }
                    onChange={(e) =>
                      setLiveDrafts((prev) => ({
                        ...prev,
                        [ev.id]: {
                          availability:
                            prev[ev.id]?.availability ?? ev.availability,
                          remainingServings: e.target.value,
                        },
                      }))
                    }
                  />
                  <button
                    type="button"
                    className="nav-cta"
                    disabled={busyId === ev.id}
                    onClick={() =>
                      void handleLiveAvailabilityUpdate(
                        ev.id,
                        ev.availability,
                        ev.remainingServings,
                      )
                    }
                  >
                    {busyId === ev.id ? 'Updating…' : 'Broadcast live update'}
                  </button>
                </div>
              )}

              <div className="wizard-submit-buttons">
                <Link href={`/events/${ev.id}/edit`} className="nav-cta">
                  Edit details
                </Link>
                {ev.status === 'PUBLISHED' && (
                  <Link href={`/events/${ev.id}`} className="nav-cta">
                    View public page ↗
                  </Link>
                )}
                {ev.status === 'DRAFT' && (
                  <button
                    type="button"
                    className="auth-submit"
                    disabled={busyId === ev.id}
                    onClick={() => void handlePublish(ev.id)}
                  >
                    {busyId === ev.id ? 'Publishing…' : 'Publish'}
                  </button>
                )}
                {(ev.status === 'DRAFT' || ev.status === 'PUBLISHED') && (
                  <button
                    type="button"
                    className="wizard-danger"
                    disabled={busyId === ev.id}
                    onClick={() => void handleCancel(ev.id)}
                  >
                    {busyId === ev.id ? 'Updating…' : 'Cancel event'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
