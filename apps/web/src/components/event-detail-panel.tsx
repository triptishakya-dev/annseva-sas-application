'use client';

import { useCallback, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { isEventAvailabilityLive } from '@annaconnect/shared';
import { fetchCurrentUser } from '@/lib/auth-client';
import { reportEventRequest } from '@/lib/dashboard-client';
import {
  fetchEventAvailabilityFeed,
  fetchEventById,
  setEventFavouriteRequest,
  submitVisitorConfirmationRequest,
} from '@/lib/events-client';
import { useEventRealtime } from '@/lib/realtime-client';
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
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmNotice, setConfirmNotice] = useState<string | null>(null);

  const refreshLive = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['public-event', eventId] });
    void queryClient.invalidateQueries({
      queryKey: ['event-availability', eventId],
    });
  }, [queryClient, eventId]);

  const realtimeConnected = useEventRealtime(eventId, refreshLive);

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

  const availabilityQuery = useQuery({
    queryKey: ['event-availability', eventId],
    queryFn: () => fetchEventAvailabilityFeed(eventId),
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
  const feed = availabilityQuery.data;
  const fresh = isEventAvailabilityLive({
    status: ev.status,
    endsAt: new Date(ev.endsAt),
    updatedAt: ev.availabilityUpdatedAt
      ? new Date(ev.availabilityUpdatedAt)
      : null,
  });
  const directionsUrl = `https://www.openstreetmap.org/?mlat=${ev.latitude}&mlon=${ev.longitude}#map=16/${ev.latitude}/${ev.longitude}`;

  async function handleVisitorConfirm(
    status: 'AVAILABLE' | 'LIMITED' | 'FINISHED',
  ) {
    if (!userQuery.data) {
      setActionError('Sign in to confirm current food availability.');
      return;
    }
    setConfirmBusy(true);
    setActionError(null);
    setConfirmNotice(null);
    try {
      await submitVisitorConfirmationRequest(ev.id, { availability: status });
      setConfirmNotice(
        `Thank you! Your ${status.toLowerCase()} confirmation was recorded.`,
      );
      refreshLive();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to submit confirmation.',
      );
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleReportSubmit() {
    if (!userQuery.data) {
      setActionError('Sign in to report an issue with a listing.');
      return;
    }
    setReportBusy(true);
    setActionError(null);
    setReportNotice(null);
    try {
      await reportEventRequest(ev.id, { reason: reportReason.trim() });
      setReportReason('');
      setReportOpen(false);
      setReportNotice('Report submitted to moderators. Thank you.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to submit report.',
      );
    } finally {
      setReportBusy(false);
    }
  }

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
              {fresh ? 'Live · updated <30m' : 'Check before travelling'}
            </span>
            {realtimeConnected && (
              <span className="live-pill">● Live socket</span>
            )}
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
          <button
            type="button"
            className="wizard-danger"
            onClick={() => setReportOpen((prev) => !prev)}
          >
            {reportOpen ? 'Close report form' : 'Report issue'}
          </button>
        </div>

        {reportNotice && (
          <p className="auth-notice" role="status">
            {reportNotice}
          </p>
        )}

        {reportOpen && (
          <div className="availability-confirm-box">
            <label>
              <span>Describe the issue (minimum 10 characters)</span>
              <textarea
                rows={3}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="e.g. Location is closed or details appear inaccurate."
              />
            </label>
            <div>
              <button
                type="button"
                className="wizard-danger"
                disabled={reportBusy || reportReason.trim().length < 10}
                onClick={() => void handleReportSubmit()}
              >
                {reportBusy ? 'Submitting…' : 'Submit moderation report'}
              </button>
            </div>
          </div>
        )}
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
        <h2>Live availability & community check-ins</h2>
        <p className="quiet">
          Official organiser status:{' '}
          <strong>
            {ev.availability} ({ev.remainingServings} servings remaining)
          </strong>
          {ev.availabilityUpdatedAt
            ? ` · updated ${new Date(ev.availabilityUpdatedAt).toLocaleString()}`
            : ''}
        </p>

        {ev.status === 'PUBLISHED' && (
          <div className="availability-confirm-box">
            <p className="description">
              At this meal right now? Share what you see (visitor confirmations
              never overwrite official organiser counts):
            </p>
            <div className="wizard-submit-buttons">
              <button
                type="button"
                className="nav-cta"
                disabled={confirmBusy}
                onClick={() => void handleVisitorConfirm('AVAILABLE')}
              >
                Confirm Available
              </button>
              <button
                type="button"
                className="nav-cta"
                disabled={confirmBusy}
                onClick={() => void handleVisitorConfirm('LIMITED')}
              >
                Confirm Limited
              </button>
              <button
                type="button"
                className="wizard-danger"
                disabled={confirmBusy}
                onClick={() => void handleVisitorConfirm('FINISHED')}
              >
                Confirm Finished
              </button>
            </div>
            {confirmNotice && (
              <p className="auth-notice" role="status">
                {confirmNotice}
              </p>
            )}
          </div>
        )}

        {feed && (
          <div className="wizard-grid-2">
            <div>
              <h3>Organiser update history</h3>
              {feed.updates.length === 0 ? (
                <p className="quiet">No availability changes logged yet.</p>
              ) : (
                <ul className="timeline-list">
                  {feed.updates.map((upd) => (
                    <li key={upd.id}>
                      <strong>{upd.availability}</strong> ·{' '}
                      {upd.remainingServings} servings ·{' '}
                      <small>
                        {upd.actorName} at{' '}
                        {new Date(upd.createdAt).toLocaleTimeString()}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3>
                Community reports (last 30m: {feed.recentVisitorSummary.total})
              </h3>
              <p className="quiet">
                Available: {feed.recentVisitorSummary.available} · Limited:{' '}
                {feed.recentVisitorSummary.limited} · Finished:{' '}
                {feed.recentVisitorSummary.finished}
              </p>
              {feed.visitorReports.length === 0 ? (
                <p className="quiet">No visitor confirmations yet.</p>
              ) : (
                <ul className="timeline-list">
                  {feed.visitorReports.map((rep) => (
                    <li key={rep.id}>
                      <strong>{rep.availability}</strong> ·{' '}
                      <small>
                        {rep.reporterName} at{' '}
                        {new Date(rep.createdAt).toLocaleTimeString()}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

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
