import {
  ALLOWED_EVENT_IMAGE_MIME_TYPES,
  MAX_EVENT_IMAGE_BYTES,
} from '@annaconnect/shared';
import { NextResponse, type NextRequest } from 'next/server';
import {
  clearSessionCookies,
  csrfForbiddenResponse,
  isSameOriginRequest,
  proxyApiFetch,
  setSessionCookies,
} from '@/lib/auth-bff';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginRequest(request)) return csrfForbiddenResponse();
  const { id } = await params;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_REQUEST', message: 'Expected multipart form data.' } },
      { status: 400 },
    );
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: { code: 'INVALID_IMAGE', message: 'Image file is required.' } },
      { status: 400 },
    );
  }

  if (file.size === 0 || file.size > MAX_EVENT_IMAGE_BYTES) {
    return NextResponse.json(
      {
        error: {
          code: 'IMAGE_TOO_LARGE',
          message: 'Image must be between 1 byte and 5 MB.',
        },
      },
      { status: 413 },
    );
  }

  const mime = file.type.toLowerCase();
  if (
    !ALLOWED_EVENT_IMAGE_MIME_TYPES.includes(
      mime as (typeof ALLOWED_EVENT_IMAGE_MIME_TYPES)[number],
    )
  ) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_IMAGE_TYPE',
          message: 'Only JPEG, PNG, and WebP images are supported.',
        },
      },
      { status: 400 },
    );
  }

  const altTextRaw = formData.get('altText');
  const altText = typeof altTextRaw === 'string' ? altTextRaw.trim() : '';
  const buffer = await file.arrayBuffer();

  const result = await proxyApiFetch(
    request,
    `/api/v1/events/${encodeURIComponent(id)}/images`,
    {
      method: 'POST',
      requireAuth: true,
      headers: {
        'Content-Type': mime,
        ...(altText ? { 'X-Image-Alt': encodeURIComponent(altText) } : {}),
      },
      body: buffer,
    },
  );

  if (result instanceof NextResponse) return result;
  const payload = (await result.response.json()) as unknown;
  const nextResponse = NextResponse.json(payload, {
    status: result.response.status,
    headers: { 'Cache-Control': 'no-store' },
  });
  if (result.refreshedSession) {
    setSessionCookies(nextResponse, result.refreshedSession);
  } else if (result.response.status === 401) {
    clearSessionCookies(nextResponse);
  }
  return nextResponse;
}
