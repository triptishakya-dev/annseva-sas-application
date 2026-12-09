'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { fetchCurrentUser } from '@/lib/auth-client';

export function AuthNav() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <AuthNavLinks />
    </QueryClientProvider>
  );
}

function AuthNavLinks() {
  const query = useQuery({
    queryKey: ['auth-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    refetchOnWindowFocus: false,
  });

  if (query.isPending) {
    return (
      <span className="auth-nav-placeholder" aria-hidden="true">
        …
      </span>
    );
  }

  if (query.data) {
    const isOrganiser =
      query.data.roles.includes('ORGANISER') ||
      query.data.roles.includes('ADMIN');
    const isAdmin = query.data.roles.includes('ADMIN');
    return (
      <span className="auth-nav-group">
        {isOrganiser && (
          <>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/events/manage">My events</Link>
            <Link href="/events/new">Host meal</Link>
          </>
        )}
        {isAdmin && <Link href="/admin">Admin</Link>}
        <Link href="/notifications">Alerts</Link>
        <Link href="/account" className="nav-cta">
          {query.data.profile?.displayName ?? 'Account'}{' '}
          <span aria-hidden="true">↗</span>
        </Link>
      </span>
    );
  }

  return (
    <span className="auth-nav-group">
      <Link href="/login">Sign in</Link>
      <Link href="/register" className="nav-cta">
        Join <span aria-hidden="true">↗</span>
      </Link>
    </span>
  );
}
