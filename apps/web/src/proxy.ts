import { NextResponse, type NextRequest } from 'next/server';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/auth-bff';

/** Guard /account and organiser /events routes when no session cookies exist. */
export function proxy(request: NextRequest) {
  const hasAccess = Boolean(request.cookies.get(ACCESS_COOKIE)?.value);
  const hasRefresh = Boolean(request.cookies.get(REFRESH_COOKIE)?.value);
  if (!hasAccess && !hasRefresh) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/account/:path*',
    '/dashboard/:path*',
    '/admin/:path*',
    '/notifications/:path*',
    '/events/new',
    '/events/manage',
    '/events/:id/edit',
  ],
};
