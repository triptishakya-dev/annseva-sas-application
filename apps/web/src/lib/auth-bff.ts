import { authSessionSchema, type AuthSession } from '@annaconnect/shared';
import { NextResponse, type NextRequest } from 'next/server';

export const ACCESS_COOKIE = 'ac_access';
export const REFRESH_COOKIE = 'ac_refresh';

const isProduction = process.env.NODE_ENV === 'production';

export function getApiUrl(path: string): string {
  const base = process.env.API_INTERNAL_URL || 'http://localhost:4200';
  return `${base}${path}`;
}

/** Reject cross-origin mutating requests to BFF auth endpoints. */
export function isSameOriginRequest(request: NextRequest): boolean {
  const host = request.headers.get('host');
  if (!host) return false;
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  const referer = request.headers.get('referer');
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }
  return true;
}

export function csrfForbiddenResponse() {
  return NextResponse.json(
    {
      error: {
        code: 'CSRF_FORBIDDEN',
        message: 'Cross-origin auth request rejected.',
      },
    },
    { status: 403 },
  );
}

export function setSessionCookies(
  response: NextResponse,
  session: AuthSession,
): void {
  response.cookies.set(ACCESS_COOKIE, session.accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    path: '/',
    maxAge: session.expiresIn,
  });
  response.cookies.set(REFRESH_COOKIE, session.refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    path: '/',
    maxAge: 30 * 24 * 60 * 60,
  });
}

export function clearSessionCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    path: '/',
    maxAge: 0,
  });
  response.cookies.set(REFRESH_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    path: '/',
    maxAge: 0,
  });
}

/** Forward a JSON auth request to the backend API without caching. */
export async function forwardAuthPost(path: string, payload: unknown) {
  try {
    const response = await fetch(getApiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    const body = (await response.json()) as {
      data?: unknown;
      error?: { code: string; message: string };
      requestId?: string;
    };

    if (!response.ok) {
      return NextResponse.json(body, { status: response.status });
    }

    const session = authSessionSchema.parse(body.data);
    const nextResponse = NextResponse.json(
      { data: { user: session.user }, requestId: body.requestId },
      { status: response.status, headers: { 'Cache-Control': 'no-store' } },
    );
    setSessionCookies(nextResponse, session);
    return nextResponse;
  } catch {
    return NextResponse.json(
      { error: { code: 'API_UNAVAILABLE', message: 'API unavailable.' } },
      { status: 503 },
    );
  }
}
