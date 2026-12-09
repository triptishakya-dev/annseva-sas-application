import { NextResponse, type NextRequest } from 'next/server';
import {
  csrfForbiddenResponse,
  forwardJsonProxy,
  isSameOriginRequest,
} from '@/lib/auth-bff';

export async function GET(request: NextRequest) {
  return forwardJsonProxy(request, '/api/v1/notifications/preferences', {
    requireAuth: true,
  });
}

export async function PATCH(request: NextRequest) {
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
  return forwardJsonProxy(request, '/api/v1/notifications/preferences', {
    method: 'PATCH',
    body,
    requireAuth: true,
  });
}
