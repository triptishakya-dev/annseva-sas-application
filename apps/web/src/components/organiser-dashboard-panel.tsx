'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { fetchCurrentUser } from '@/lib/auth-client';
import {
  fetchOrganiserDashboard,
  submitOrganiserVerification,
} from '@/lib/dashboard-client';

export function OrganiserDashboardPanel() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <OrganiserDashboardContent />
    </QueryClientProvider>
  );
}

function OrganiserDashboardContent() {
  const queryClient = useQueryClient();
  const [evidenceNote, setEvidenceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const userQuery = useQuery({
    queryKey: ['org-dash-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const isOrganiser = Boolean(
    userQuery.data?.roles.includes('ORGANISER') ||
      userQuery.data?.roles.includes('ADMIN'),
  );

  const dashQuery = useQuery({
    queryKey: ['organiser-dashboard'],
    queryFn: fetchOrganiserDashboard,
    enabled: isOrganiser,
    retry: false,
    refetchOnWindowFocus: false,
  });

  async function handleVerificationSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await submitOrganiserVerification({ evidenceNote: evidenceNote.trim() });
      setEvidenceNote('');
      setNotice('Verification request submitted for admin review.');
      await queryClient.invalidateQueries({
        queryKey: ['organiser-dashboard'],
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to submit verification.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (userQuery.isPending || (isOrganiser && dashQuery.isPending)) {
    return (
      <section className="auth-card" aria-busy="true">
        <p>Loading organiser analytics…</p>
      </section>
    );
  }

  if (!userQuery.data) {
    return (
      <section className="auth-card">
        <h2>Sign in required</h2>
        <p>Sign in with an organiser account to view your dashboard.</p>
        <Link href="/login?next=/dashboard" className="primary auth-submit">
          Sign in
        </Link>
      </section>
    );
  }

  if (!isOrganiser) {
    return (
      <section className="auth-card">
        <h2>Organiser role required</h2>
        <p>Only Organiser accounts have access to event analytics.</p>
        <Link href="/register" className="primary auth-submit">
          Create organiser account
        </Link>
      </section>
    );
  }

  if (dashQuery.isError || !dashQuery.data) {
    return (
      <section className="auth-card">
        <p className="auth-error" role="alert">
          {dashQuery.error instanceof Error
            ? dashQuery.error.message
            : 'Unable to load dashboard.'}
        </p>
      </section>
    );
  }

  const { organiser, latestVerification, totals, events } = dashQuery.data;

  return (
    <div className="manage-stack">
      <section className="auth-card">
        <div className="account-header">
          <div>
            <p className="eyebrow">
              <span /> ORGANISER PROFILE
            </p>
            <h2>{organiser.organisationName}</h2>
          </div>
          <span
            className={organiser.verifiedAt ? 'live-pill' : 'role-badge'}
          >
            {organiser.verifiedAt ? 'Verified organiser' : 'Unverified'}
          </span>
        </div>

        {!organiser.verifiedAt && (
          <div className="availability-confirm-box">
            {latestVerification?.status === 'PENDING' ? (
              <p className="description">
                Verification request submitted on{' '}
                {new Date(latestVerification.createdAt).toLocaleDateString()} is{' '}
                <strong>PENDING</strong> admin review.
              </p>
            ) : (
              <form
                className="auth-fields"
                onSubmit={(e) => void handleVerificationSubmit(e)}
              >
                {latestVerification?.status === 'REJECTED' && (
                  <p className="auth-error">
                    Previous request rejected:{' '}
                    {latestVerification.reviewNote || 'No note provided.'}
                  </p>
                )}
                <label>
                  <span>
                    Request organiser verification (trust / temple / NGO
                    registration note)
                  </span>
                  <textarea
                    rows={2}
                    required
                    minLength={5}
                    maxLength={500}
                    value={evidenceNote}
                    onChange={(e) => setEvidenceNote(e.target.value)}
                    placeholder="Trust registration number, address, and contact reference"
                  />
                </label>
                <div>
                  <button
                    type="submit"
                    className="auth-submit"
                    disabled={submitting}
                  >
                    {submitting ? 'Submitting…' : 'Submit for verification'}
                  </button>
                </div>
              </form>
            )}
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
          </div>
        )}
      </section>

      <section className="metric-grid">
        <article className="metric-card">
          <span>Published events</span>
          <strong>{totals.publishedEvents}</strong>
          <small>{totals.totalEvents} total listings</small>
        </article>
        <article className="metric-card">
          <span>Active servings left</span>
          <strong>{totals.activeRemainingServings}</strong>
          <small>Across published meals</small>
        </article>
        <article className="metric-card">
          <span>Unique daily views</span>
          <strong>{totals.totalViews}</strong>
          <small>Deduplicated visitor views</small>
        </article>
        <article className="metric-card">
          <span>Saved favourites</span>
          <strong>{totals.totalFavourites}</strong>
          <small>
            {totals.totalAvailabilityUpdates} live updates ·{' '}
            {totals.totalVisitorReports} check-ins
          </small>
        </article>
      </section>

      <section className="auth-card">
        <div className="account-header">
          <h2>Event performance</h2>
          <div className="wizard-submit-buttons">
            <Link href="/events/new" className="auth-submit">
              + Host meal
            </Link>
            <Link href="/events/manage" className="nav-cta">
              Manage events
            </Link>
          </div>
        </div>

        {events.length === 0 ? (
          <p className="description">No events created yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Status</th>
                  <th>Servings</th>
                  <th>Views</th>
                  <th>Saves</th>
                  <th>Updates</th>
                  <th>Open reports</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td>
                      <strong>{ev.title}</strong>
                      <div className="quiet">{ev.city}</div>
                    </td>
                    <td>
                      <span className="role-badge">{ev.status}</span>
                    </td>
                    <td>
                      {ev.remainingServings}/{ev.estimatedServings}
                    </td>
                    <td>{ev.viewsCount}</td>
                    <td>{ev.favouritesCount}</td>
                    <td>{ev.availabilityUpdatesCount}</td>
                    <td>{ev.openReportsCount}</td>
                    <td>
                      <Link href={`/events/${ev.id}/edit`} className="nav-cta">
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
