import type { NextRequest } from 'next/server';
import {
  csrfForbiddenResponse,
  forwardJsonProxy,
  isSameOriginRequest,
} from '@/lib/auth-bff';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginRequest(request)) return csrfForbiddenResponse();
  const { id } = await params;
  return forwardJsonProxy(
    request,
    `/api/v1/events/${encodeURIComponent(id)}/favourite`,
    { method: 'POST', requireAuth: true },
  );
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginRequest(request)) return csrfForbiddenResponse();
  const { id } = await params;
  return forwardJsonProxy(
    request,
    `/api/v1/events/${encodeURIComponent(id)}/favourite`,
    { method: 'DELETE', requireAuth: true },
  );
}
