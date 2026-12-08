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
import { isAvailabilityFresh } from '@annaconnect/shared';
import { fetchCurrentUser } from '@/lib/auth-client';
import {
  fetchEventById,
  setEventFavouriteRequest,
} from '@/lib/events-client';
import { EventMap } from '@/components/event-map';

export function EventDetailPanel({ eventId }: { eventId: string }) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <EventDetailContent eventId={eventId} />
    </QueryClientProvider>
  );
}

function EventDetailContent({ eventId }: { eventId: string }) {
  const queryClient = useQueryClient();
  const [favBusy, setFavBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const userQuery = useQuery({
    queryKey: ['detail-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const eventQuery = useQuery({
    queryKey: ['public-event', eventId],
    queryFn: () => fetchEventById(eventId),
    retry: false,
    refetchOnWindowFocus: false,
  });

  if (eventQuery.isPending) {
    return (
      <section className="auth-card" aria-busy="true">
        <p>Loading event details…</p>
      </section>
    );
  }

  if (eventQuery.isError || !eventQuery.data) {
    return (
      <section className="auth-card">
        <h2>Event unavailable</h2>
        <p className="auth-error" role="alert">
          {eventQuery.error instanceof Error
            ? eventQuery.error.message
            : 'This event could not be found.'}
        </p>
        <Link href="/discover" className="nav-cta">
          Browse events
        </Link>
      </section>
    );
  }

  const ev = eventQuery.data;
  const fresh = ev.availabilityUpdatedAt
    ? isAvailabilityFresh(new Date(ev.availabilityUpdatedAt))
    : false;
  const directionsUrl = `https://www.openstreetmap.org/?mlat=${ev.latitude}&mlon=${ev.longitude}#map=16/${ev.latitude}/${ev.longitude}`;

  async function handleFavouriteToggle() {
    if (!userQuery.data) {
      setActionError('Sign in to save favourite events.');
      return;
    }
    setFavBusy(true);
    setActionError(null);
    try {
      await setEventFavouriteRequest(ev.id, !ev.isFavourited);
      await queryClient.invalidateQueries({
        queryKey: ['public-event', eventId],
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update favourite.',
      );
    } finally {
      setFavBusy(false);
    }
  }

  return (
    <div className="manage-stack">
      <section className="auth-card">
        <div className="account-header">
          <div>
            <p className="eyebrow">
              <span /> {ev.category.name.toUpperCase()} · {ev.diet}
            </p>
            <h1>{ev.title}</h1>
          </div>
          <div className="wizard-submit-buttons">
            <span className="role-badge">{ev.availability}</span>
            <span className="role-badge">
              {fresh ? 'Updated within 30m' : 'Check before travelling'}
            </span>
          </div>
        </div>

        {ev.isDemo && (
          <p className="auth-error" role="note">
            Demo fixture event — fictional data only. Do not travel to this
            location for food.
          </p>
        )}

        <p className="description">{ev.description}</p>

        <dl className="account-meta">
          <div>
            <dt>Organiser</dt>
            <dd>
              {ev.organiserName}{' '}
              {ev.organiserVerified ? '· Verified organiser' : ''}
            </dd>
          </div>
          <div>
            <dt>Address</dt>
            <dd>
              {ev.address}, {ev.city}, {ev.state} {ev.postalCode}
            </dd>
          </div>
          <div>
            <dt>Schedule ({ev.timezone})</dt>
            <dd>
              {new Date(ev.startsAt).toLocaleString()} –{' '}
              {new Date(ev.endsAt).toLocaleString()}
            </dd>
          </div>
          <div>
            <dt>Servings</dt>
            <dd>
              {ev.remainingServings} of {ev.estimatedServings} estimated
              servings remaining
            </dd>
          </div>
          {ev.contactPhone && (
            <div>
              <dt>Contact phone</dt>
              <dd>{ev.contactPhone}</dd>
            </div>
          )}
        </dl>

        {actionError && (
          <p className="auth-error" role="alert">
            {actionError}
          </p>
        )}

        <div className="wizard-submit-buttons">
          <button
            type="button"
            className={ev.isFavourited ? 'auth-submit' : 'nav-cta'}
            disabled={favBusy}
            onClick={() => void handleFavouriteToggle()}
          >
            {ev.isFavourited ? '★ Saved to favourites' : '☆ Save event'} (
            {ev.favouriteCount})
          </button>
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="nav-cta"
          >
            Open map directions ↗
          </a>
        </div>
      </section>

      <section className="auth-card">
        <h2>Food menu</h2>
        <div className="role-list">
          {ev.foodItems.map((fi) => (
            <div key={fi.id} className="menu-badge-card">
              <strong>{fi.name}</strong>
              <span className="role-badge">{fi.diet}</span>
              {fi.notes && <small>{fi.notes}</small>}
            </div>
          ))}
        </div>
      </section>

      {ev.images.length > 0 && (
        <section className="auth-card">
          <h2>Photos</h2>
          <div className="image-grid">
            {ev.images.map((img) => (
              <figure key={img.id} className="image-tile">
                <Image
                  src={img.url}
                  alt={img.altText}
                  width={400}
                  height={280}
                  unoptimized
                />
                <figcaption>{img.altText}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <section className="auth-card">
        <h2>Location</h2>
        <EventMap
          events={[ev]}
          center={{ latitude: ev.latitude, longitude: ev.longitude }}
          height={320}
        />
      </section>
    </div>
  );
}
