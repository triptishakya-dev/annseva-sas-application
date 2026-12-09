import { NextResponse, type NextRequest } from 'next/server';
import {
  csrfForbiddenResponse,
  forwardJsonProxy,
  isSameOriginRequest,
} from '@/lib/auth-bff';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return forwardJsonProxy(
    request,
    `/api/v1/events/${encodeURIComponent(id)}/availability`,
  );
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginRequest(request)) return csrfForbiddenResponse();
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_REQUEST', message: 'Invalid JSON body.' } },
      { status: 400 },
    );
  }
  return forwardJsonProxy(
    request,
    `/api/v1/events/${encodeURIComponent(id)}/availability`,
    { method: 'POST', body, requireAuth: true },
  );
}
