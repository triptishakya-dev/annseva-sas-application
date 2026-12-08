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

/**
 * Forward an HTTP request to the backend API, refreshing access cookies once on 401
 * if a refresh token cookie is present.
 */
export async function proxyApiFetch(
  request: NextRequest,
  path: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: BodyInit;
    requireAuth?: boolean;
  } = {},
): Promise<{
  response: Response;
  refreshedSession: AuthSession | null;
} | NextResponse> {
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;

  if (options.requireAuth && !accessToken && !refreshToken) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  let activeToken = accessToken;
  let refreshedSession: AuthSession | null = null;

  async function tryRefresh(): Promise<AuthSession | null> {
    if (!refreshToken) return null;
    const refreshRes = await fetch(getApiUrl('/api/v1/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!refreshRes.ok) return null;
    const refreshBody = (await refreshRes.json()) as { data: unknown };
    return authSessionSchema.parse(refreshBody.data);
  }

  try {
    if (!activeToken && refreshToken) {
      refreshedSession = await tryRefresh();
      if (refreshedSession) {
        activeToken = refreshedSession.accessToken;
      } else if (options.requireAuth) {
        const unauth = NextResponse.json(
          { error: { code: 'UNAUTHORIZED', message: 'Session expired.' } },
          { status: 401, headers: { 'Cache-Control': 'no-store' } },
        );
        clearSessionCookies(unauth);
        return unauth;
      }
    }

    const buildHeaders = (token?: string) => ({
      ...(options.headers ?? {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    });

    let apiRes = await fetch(getApiUrl(path), {
      method: options.method ?? 'GET',
      headers: buildHeaders(activeToken),
      body: options.body,
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });

    if (apiRes.status === 401 && refreshToken && !refreshedSession) {
      refreshedSession = await tryRefresh();
      if (refreshedSession) {
        activeToken = refreshedSession.accessToken;
        apiRes = await fetch(getApiUrl(path), {
          method: options.method ?? 'GET',
          headers: buildHeaders(activeToken),
          body: options.body,
          cache: 'no-store',
          signal: AbortSignal.timeout(15_000),
        });
      }
    }

    return { response: apiRes, refreshedSession };
  } catch {
    return NextResponse.json(
      { error: { code: 'API_UNAVAILABLE', message: 'API unavailable.' } },
      { status: 503 },
    );
  }
}

export async function forwardJsonProxy(
  request: NextRequest,
  path: string,
  options: {
    method?: string;
    body?: unknown;
    requireAuth?: boolean;
  } = {},
): Promise<NextResponse> {
  const result = await proxyApiFetch(request, path, {
    method: options.method,
    requireAuth: options.requireAuth,
    ...(options.body !== undefined
      ? {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(options.body),
        }
      : {}),
  });

  if (result instanceof NextResponse) return result;

  const payload = (await result.response.json()) as unknown;
  const nextResponse = NextResponse.json(payload, {
    status: result.response.status,
    headers: { 'Cache-Control': 'no-store' },
  });
  if (result.refreshedSession) {
    setSessionCookies(nextResponse, result.refreshedSession);
  } else if (result.response.status === 401 && options.requireAuth) {
    clearSessionCookies(nextResponse);
  }
  return nextResponse;
}
