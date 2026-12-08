import { NextResponse, type NextRequest } from 'next/server';
import {
  csrfForbiddenResponse,
  forwardJsonProxy,
  isSameOriginRequest,
  proxyApiFetch,
  setSessionCookies,
} from '@/lib/auth-bff';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; imageId: string }> },
) {
  const { id, imageId } = await params;
  const result = await proxyApiFetch(
    request,
    `/api/v1/events/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}`,
  );
  if (result instanceof NextResponse) return result;

  if (!result.response.ok) {
    return NextResponse.json(
      { error: { code: 'IMAGE_NOT_FOUND', message: 'Image not found.' } },
      { status: result.response.status },
    );
  }

  const bytes = await result.response.arrayBuffer();
  const contentType =
    result.response.headers.get('content-type') || 'application/octet-stream';
  const nextResponse = new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=300',
    },
  });
  if (result.refreshedSession) {
    setSessionCookies(nextResponse, result.refreshedSession);
  }
  return nextResponse;
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; imageId: string }> },
) {
  if (!isSameOriginRequest(request)) return csrfForbiddenResponse();
  const { id, imageId } = await params;
  return forwardJsonProxy(
    request,
    `/api/v1/events/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}`,
    { method: 'DELETE', requireAuth: true },
  );
}
