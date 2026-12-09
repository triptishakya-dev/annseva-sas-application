'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { fetchCurrentUser } from '@/lib/auth-client';
import {
  fetchAdminOverview,
  fetchAdminReports,
  fetchAdminUsers,
  fetchAdminVerifications,
  moderateReportRequest,
  reviewVerificationRequest,
  updateUserStatusRequest,
} from '@/lib/dashboard-client';

type AdminTab = 'overview' | 'verifications' | 'reports' | 'users';

export function AdminDashboardPanel() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <AdminDashboardContent />
    </QueryClientProvider>
  );
}

function AdminDashboardContent() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const userQuery = useQuery({
    queryKey: ['admin-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const isAdmin = Boolean(userQuery.data?.roles.includes('ADMIN'));

  const overviewQuery = useQuery({
    queryKey: ['admin-overview'],
    queryFn: fetchAdminOverview,
    enabled: isAdmin,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const verificationsQuery = useQuery({
    queryKey: ['admin-verifications'],
    queryFn: () => fetchAdminVerifications(),
    enabled: isAdmin && tab === 'verifications',
    retry: false,
    refetchOnWindowFocus: false,
  });

  const reportsQuery = useQuery({
    queryKey: ['admin-reports'],
    queryFn: () => fetchAdminReports(),
    enabled: isAdmin && tab === 'reports',
    retry: false,
    refetchOnWindowFocus: false,
  });

  const usersQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: fetchAdminUsers,
    enabled: isAdmin && tab === 'users',
    retry: false,
    refetchOnWindowFocus: false,
  });

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-verifications'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
  }

  async function handleReviewVerification(
    id: string,
    status: 'APPROVED' | 'REJECTED',
  ) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await reviewVerificationRequest(id, {
        status,
        reviewNote: notes[id]?.trim() || undefined,
      });
      setNotice(`Verification ${status.toLowerCase()}.`);
      invalidateAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleModerateReport(
    id: string,
    status: 'RESOLVED' | 'DISMISSED',
    cancelEvent: boolean,
  ) {
    const resolution =
      notes[id]?.trim() ||
      (cancelEvent
        ? 'Event cancelled after moderation review.'
        : `Report marked ${status.toLowerCase()}.`);
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await moderateReportRequest(id, { status, resolution, cancelEvent });
      setNotice(`Report ${status.toLowerCase()}.`);
      invalidateAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Moderation failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleUserStatus(
    userId: string,
    nextStatus: 'ACTIVE' | 'SUSPENDED',
  ) {
    setBusyId(userId);
    setError(null);
    setNotice(null);
    try {
      await updateUserStatusRequest(userId, { status: nextStatus });
      setNotice(`User status updated to ${nextStatus}.`);
      invalidateAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setBusyId(null);
    }
  }

  if (userQuery.isPending) {
    return (
      <section className="auth-card" aria-busy="true">
        <p>Checking administrator permissions…</p>
      </section>
    );
  }

  if (!userQuery.data) {
    return (
      <section className="auth-card">
        <h2>Sign in required</h2>
        <Link href="/login?next=/admin" className="primary auth-submit">
          Sign in
        </Link>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="auth-card">
        <h2>Administrator access required</h2>
        <p>
          This moderation console is restricted to accounts with the{' '}
          <code>ADMIN</code> role.
        </p>
        <Link href="/" className="nav-cta">
          Return home
        </Link>
      </section>
    );
  }

  const overview = overviewQuery.data;

  return (
    <div className="manage-stack">
      <div className="wizard-steps" role="tablist" aria-label="Admin sections">
        <button
          type="button"
          className={tab === 'overview' ? 'wizard-step active' : 'wizard-step'}
          onClick={() => setTab('overview')}
        >
          Overview & Audit Log
        </button>
        <button
          type="button"
          className={
            tab === 'verifications' ? 'wizard-step active' : 'wizard-step'
          }
          onClick={() => setTab('verifications')}
        >
          Verifications ({overview?.totals.pendingVerifications ?? 0})
        </button>
        <button
          type="button"
          className={tab === 'reports' ? 'wizard-step active' : 'wizard-step'}
          onClick={() => setTab('reports')}
        >
          Open Reports ({overview?.totals.openReports ?? 0})
        </button>
        <button
          type="button"
          className={tab === 'users' ? 'wizard-step active' : 'wizard-step'}
          onClick={() => setTab('users')}
        >
          Users ({overview?.totals.totalUsers ?? 0})
        </button>
      </div>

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

      {tab === 'overview' && overview && (
        <>
          <section className="metric-grid">
            <article className="metric-card">
              <span>Users</span>
              <strong>{overview.totals.totalUsers}</strong>
              <small>
                {overview.totals.activeUsers} active ·{' '}
                {overview.totals.suspendedUsers} suspended
              </small>
            </article>
            <article className="metric-card">
              <span>Organisers</span>
              <strong>{overview.totals.verifiedOrganisers}</strong>
              <small>
                of {overview.totals.totalOrganisers} verified ·{' '}
                {overview.totals.pendingVerifications} pending
              </small>
            </article>
            <article className="metric-card">
              <span>Events</span>
              <strong>{overview.totals.publishedEvents}</strong>
              <small>{overview.totals.totalEvents} total listings</small>
            </article>
            <article className="metric-card">
              <span>Engagement</span>
              <strong>{overview.totals.totalViews}</strong>
              <small>
                views · {overview.totals.totalFavourites} favourites ·{' '}
                {overview.totals.openReports} open reports
              </small>
            </article>
          </section>

          <section className="auth-card">
            <h2>Recent admin audit log</h2>
            {overview.recentAuditLogs.length === 0 ? (
              <p className="quiet">No moderation actions recorded yet.</p>
            ) : (
              <ul className="timeline-list">
                {overview.recentAuditLogs.map((log) => (
                  <li key={log.id}>
                    <strong>{log.action}</strong> on {log.entityType} (
                    <code>{log.entityId}</code>) by {log.actorEmail} ·{' '}
                    <small>{new Date(log.createdAt).toLocaleString()}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {tab === 'verifications' && (
        <section className="auth-card">
          <h2>Organiser verifications</h2>
          {(verificationsQuery.data ?? []).length === 0 ? (
            <p className="quiet">No verification requests found.</p>
          ) : (
            <div className="manage-list">
              {(verificationsQuery.data ?? []).map((v) => (
                <article key={v.id} className="availability-confirm-box">
                  <div className="account-header">
                    <div>
                      <strong>{v.organiserName}</strong> ({v.organiserEmail})
                    </div>
                    <span className="role-badge">{v.status}</span>
                  </div>
                  <p className="quiet">Evidence: {v.evidenceKey}</p>
                  {v.status === 'PENDING' ? (
                    <div className="live-manage-bar">
                      <input
                        type="text"
                        placeholder="Review note (optional)"
                        value={notes[v.id] ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({
                            ...prev,
                            [v.id]: e.target.value,
                          }))
                        }
                        style={{ flex: 1, minWidth: '180px' }}
                      />
                      <button
                        type="button"
                        className="auth-submit"
                        disabled={busyId === v.id}
                        onClick={() =>
                          void handleReviewVerification(v.id, 'APPROVED')
                        }
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="wizard-danger"
                        disabled={busyId === v.id}
                        onClick={() =>
                          void handleReviewVerification(v.id, 'REJECTED')
                        }
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    v.reviewNote && (
                      <p className="quiet">Review note: {v.reviewNote}</p>
                    )
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'reports' && (
        <section className="auth-card">
          <h2>Event moderation reports</h2>
          {(reportsQuery.data ?? []).length === 0 ? (
            <p className="quiet">No event reports found.</p>
          ) : (
            <div className="manage-list">
              {(reportsQuery.data ?? []).map((r) => (
                <article key={r.id} className="availability-confirm-box">
                  <div className="account-header">
                    <div>
                      <strong>{r.eventTitle}</strong> ({r.eventCity}) · Event:{' '}
                      {r.eventStatus}
                    </div>
                    <span className="role-badge">{r.status}</span>
                  </div>
                  <p className="description">{r.reason}</p>
                  <p className="quiet">
                    Reported by {r.reporterName} on{' '}
                    {new Date(r.createdAt).toLocaleString()}
                  </p>
                  {r.status === 'OPEN' ? (
                    <div className="live-manage-bar">
                      <input
                        type="text"
                        placeholder="Moderation resolution note"
                        value={notes[r.id] ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({
                            ...prev,
                            [r.id]: e.target.value,
                          }))
                        }
                        style={{ flex: 1, minWidth: '180px' }}
                      />
                      <button
                        type="button"
                        className="nav-cta"
                        disabled={busyId === r.id}
                        onClick={() =>
                          void handleModerateReport(r.id, 'DISMISSED', false)
                        }
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        className="auth-submit"
                        disabled={busyId === r.id}
                        onClick={() =>
                          void handleModerateReport(r.id, 'RESOLVED', false)
                        }
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        className="wizard-danger"
                        disabled={busyId === r.id}
                        onClick={() =>
                          void handleModerateReport(r.id, 'RESOLVED', true)
                        }
                      >
                        Resolve & cancel event
                      </button>
                    </div>
                  ) : (
                    r.resolution && (
                      <p className="quiet">Resolution: {r.resolution}</p>
                    )
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'users' && (
        <section className="auth-card">
          <h2>Platform accounts</h2>
          <div className="table-scroll">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Roles</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(usersQuery.data ?? []).map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.displayName}</strong>
                      <div className="quiet">{u.email}</div>
                    </td>
                    <td>{u.roles.join(', ')}</td>
                    <td>
                      <span className="role-badge">{u.status}</span>
                    </td>
                    <td>
                      {u.id !== userQuery.data?.id && (
                        <button
                          type="button"
                          className={
                            u.status === 'ACTIVE' ? 'wizard-danger' : 'nav-cta'
                          }
                          disabled={busyId === u.id}
                          onClick={() =>
                            void handleToggleUserStatus(
                              u.id,
                              u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                            )
                          }
                        >
                          {u.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
