import { NextRequest, NextResponse } from 'next/server';
import { describe, expect, it } from 'vitest';
import {
  ACCESS_COOKIE,
  isSameOriginRequest,
  REFRESH_COOKIE,
  setSessionCookies,
  clearSessionCookies,
} from '@/lib/auth-bff';
import { proxy } from '@/proxy';
import { POST as eventsPost } from '@/app/api/events/route';
import { POST as logoutPost } from '@/app/api/auth/logout/route';
import { POST as readAllPost } from '@/app/api/notifications/read-all/route';
import { POST as moderatePost } from '@/app/api/admin/reports/[id]/moderate/route';

describe('Phase 8 Web BFF and proxy security', () => {
  it('validates same-origin headers and rejects spoofed or cross-origin origins', () => {
    const validReq = new NextRequest('http://localhost:3200/api/events', {
      method: 'POST',
      headers: {
        host: 'localhost:3200',
        origin: 'http://localhost:3200',
      },
    });
    expect(isSameOriginRequest(validReq)).toBe(true);

    const evilOrigin = new NextRequest('http://localhost:3200/api/events', {
      method: 'POST',
      headers: {
        host: 'localhost:3200',
        origin: 'https://evil.example',
      },
    });
    expect(isSameOriginRequest(evilOrigin)).toBe(false);

    const nullOrigin = new NextRequest('http://localhost:3200/api/events', {
      method: 'POST',
      headers: {
        host: 'localhost:3200',
        origin: 'null',
      },
    });
    expect(isSameOriginRequest(nullOrigin)).toBe(false);

    const evilReferer = new NextRequest('http://localhost:3200/api/events', {
      method: 'POST',
      headers: {
        host: 'localhost:3200',
        referer: 'https://evil.example/phish',
      },
    });
    expect(isSameOriginRequest(evilReferer)).toBe(false);
  });

  it('rejects cross-origin mutations with 403 CSRF_FORBIDDEN across BFF endpoints', async () => {
    const crossOriginInit = {
      method: 'POST',
      headers: {
        host: 'localhost:3200',
        origin: 'https://attacker.example',
        'content-type': 'application/json',
      },
      body: JSON.stringify({}),
    };

    const resEvents = await eventsPost(
      new NextRequest('http://localhost:3200/api/events', crossOriginInit),
    );
    expect(resEvents.status).toBe(403);
    expect((await resEvents.json()).error.code).toBe('CSRF_FORBIDDEN');

    const resLogout = await logoutPost(
      new NextRequest('http://localhost:3200/api/auth/logout', crossOriginInit),
    );
    expect(resLogout.status).toBe(403);

    const resReadAll = await readAllPost(
      new NextRequest(
        'http://localhost:3200/api/notifications/read-all',
        crossOriginInit,
      ),
    );
    expect(resReadAll.status).toBe(403);

    const resModerate = await moderatePost(
      new NextRequest(
        'http://localhost:3200/api/admin/reports/00000000-0000-4000-8000-000000000001/moderate',
        crossOriginInit,
      ),
      {
        params: Promise.resolve({
          id: '00000000-0000-4000-8000-000000000001',
        }),
      },
    );
    expect(resModerate.status).toBe(403);
  });

  it('sets httpOnly sameSite=lax cookies and clears them on logout', () => {
    const response = NextResponse.json({ ok: true });
    setSessionCookies(response, {
      accessToken: 'access-123',
      refreshToken: 'refresh-456',
      expiresIn: 900,
      user: {
        id: '00000000-0000-4000-8000-000000000001',
        email: 'user@example.com',
        status: 'ACTIVE',
        emailVerifiedAt: null,
        roles: ['USER'],
        profile: null,
        organiser: null,
      },
    });

    const access = response.cookies.get(ACCESS_COOKIE);
    const refresh = response.cookies.get(REFRESH_COOKIE);
    expect(access?.httpOnly).toBe(true);
    expect(access?.sameSite).toBe('lax');
    expect(refresh?.httpOnly).toBe(true);
    expect(refresh?.maxAge).toBe(30 * 24 * 60 * 60);

    clearSessionCookies(response);
    expect(response.cookies.get(ACCESS_COOKIE)?.maxAge).toBe(0);
    expect(response.cookies.get(REFRESH_COOKIE)?.maxAge).toBe(0);
  });

  it('redirects unauthenticated requests on protected routes via proxy()', () => {
    const anonReq = new NextRequest('http://localhost:3200/admin');
    const redirectRes = proxy(anonReq);
    expect(redirectRes.status).toBe(307);
    expect(redirectRes.headers.get('location')).toBe(
      'http://localhost:3200/login?next=%2Fadmin',
    );

    const authedReq = new NextRequest('http://localhost:3200/dashboard', {
      headers: { cookie: `${ACCESS_COOKIE}=token` },
    });
    const nextRes = proxy(authedReq);
    expect(nextRes.status).toBe(200);
  });
});
