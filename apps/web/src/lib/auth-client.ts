import { authUserSchema, type AuthUser } from '@annaconnect/shared';

/** Fetch the current authenticated user via the Next.js BFF cookie proxy. */
export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const response = await fetch('/api/auth/me', {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401) return null;
  if (!response.ok) {
    throw new Error('Unable to verify session right now.');
  }
  const body = (await response.json()) as { data?: { user?: unknown } };
  return authUserSchema.parse(body.data?.user);
}
