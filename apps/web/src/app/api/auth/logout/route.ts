import { NextResponse, type NextRequest } from 'next/server';
import {
  clearSessionCookies,
  csrfForbiddenResponse,
  getApiUrl,
  isSameOriginRequest,
  REFRESH_COOKIE,
} from '@/lib/auth-bff';

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return csrfForbiddenResponse();
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    try {
      await fetch(getApiUrl('/api/v1/auth/logout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // Clear local session cookies even if API revocation fails transiently.
    }
  }
  const response = NextResponse.json(
    { data: { loggedOut: true } },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
  clearSessionCookies(response);
  return response;
}
