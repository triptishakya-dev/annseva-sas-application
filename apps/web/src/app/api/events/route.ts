import { NextResponse, type NextRequest } from 'next/server';
import {
  csrfForbiddenResponse,
  forwardJsonProxy,
  isSameOriginRequest,
} from '@/lib/auth-bff';

export async function GET(request: NextRequest) {
  const qs = request.nextUrl.searchParams.toString();
  const path = qs ? `/api/v1/events?${qs}` : '/api/v1/events';
  return forwardJsonProxy(request, path);
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return csrfForbiddenResponse();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_REQUEST', message: 'Invalid JSON body.' } },
      { status: 400 },
    );
  }
  return forwardJsonProxy(request, '/api/v1/events', {
    method: 'POST',
    body,
    requireAuth: true,
  });
}
