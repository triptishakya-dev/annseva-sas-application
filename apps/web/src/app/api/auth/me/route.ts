import { authSessionSchema, authUserSchema } from '@annaconnect/shared';
import { NextResponse, type NextRequest } from 'next/server';
import {
  ACCESS_COOKIE,
  clearSessionCookies,
  getApiUrl,
  REFRESH_COOKIE,
  setSessionCookies,
} from '@/lib/auth-bff';

export async function GET(request: NextRequest) {
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;

  if (!accessToken && !refreshToken) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Not signed in.' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    if (accessToken) {
      const meResponse = await fetch(getApiUrl('/api/v1/auth/me'), {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (meResponse.ok) {
        const body = (await meResponse.json()) as {
          data: { user: unknown };
          requestId?: string;
        };
        const user = authUserSchema.parse(body.data.user);
        return NextResponse.json(
          { data: { user }, requestId: body.requestId },
          { status: 200, headers: { 'Cache-Control': 'no-store' } },
        );
      }
    }

    if (refreshToken) {
      const refreshResponse = await fetch(getApiUrl('/api/v1/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (refreshResponse.ok) {
        const body = (await refreshResponse.json()) as {
          data: unknown;
          requestId?: string;
        };
        const session = authSessionSchema.parse(body.data);
        const response = NextResponse.json(
          { data: { user: session.user }, requestId: body.requestId },
          { status: 200, headers: { 'Cache-Control': 'no-store' } },
        );
        setSessionCookies(response, session);
        return response;
      }
    }

    const unauth = NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Session expired.' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
    clearSessionCookies(unauth);
    return unauth;
  } catch {
    return NextResponse.json(
      { error: { code: 'API_UNAVAILABLE', message: 'API unavailable.' } },
      { status: 503 },
    );
  }
}
