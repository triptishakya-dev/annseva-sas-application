'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { fetchCurrentUser } from '@/lib/auth-client';

export function AccountPanel() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <AccountDetails />
    </QueryClientProvider>
  );
}

function AccountDetails() {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const query = useQuery({
    queryKey: ['account-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    refetchOnWindowFocus: false,
  });

  async function handleLogout() {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  if (query.isPending) {
    return (
      <section className="auth-card" aria-busy="true">
        <p>Loading your account session…</p>
      </section>
    );
  }

  if (query.isError) {
    return (
      <section className="auth-card">
        <p className="auth-error" role="alert">
          Unable to verify your session. Please ensure the API is running.
        </p>
      </section>
    );
  }

  const user = query.data;
  if (!user) {
    return (
      <section className="auth-card">
        <h2>Not signed in</h2>
        <p>Your session has expired or you are not signed in yet.</p>
        <Link href="/login" className="primary auth-submit">
          Sign in
        </Link>
      </section>
    );
  }

  return (
    <section className="auth-card">
      <div className="account-header">
        <div>
          <p className="eyebrow">
            <span /> ACTIVE SESSION
          </p>
          <h2>{user.profile?.displayName ?? user.email}</h2>
        </div>
        <button
          type="button"
          className="nav-cta"
          disabled={signingOut}
          onClick={() => void handleLogout()}
        >
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>

      <dl className="account-meta">
        <div>
          <dt>Email</dt>
          <dd>{user.email}</dd>
        </div>
        <div>
          <dt>Account status</dt>
          <dd>{user.status}</dd>
        </div>
        <div>
          <dt>Roles (RBAC)</dt>
          <dd className="role-list">
            {user.roles.map((role) => (
              <span key={role} className="role-badge">
                {role}
              </span>
            ))}
          </dd>
        </div>
        {user.profile?.city && (
          <div>
            <dt>City</dt>
            <dd>{user.profile.city}</dd>
          </div>
        )}
        {user.organiser && (
          <div>
            <dt>Organiser profile</dt>
            <dd>
              {user.organiser.organisationName} (
              {user.organiser.verifiedAt ? 'Verified' : 'Pending verification'})
            </dd>
          </div>
        )}
      </dl>

      <div className="wizard-submit-buttons">
        <Link href="/notifications" className="nav-cta">
          Alerts & preferences
        </Link>
        {(user.roles.includes('ORGANISER') || user.roles.includes('ADMIN')) && (
          <>
            <Link href="/dashboard" className="auth-submit">
              Organiser dashboard
            </Link>
            <Link href="/events/new" className="nav-cta">
              + Host a meal
            </Link>
            <Link href="/events/manage" className="nav-cta">
              Manage my events
            </Link>
            {user.roles.includes('ADMIN') && (
              <Link href="/admin" className="nav-cta">
                Admin moderation
              </Link>
            )}
          </>
        )}
      </div>
    </section>
  );
}
