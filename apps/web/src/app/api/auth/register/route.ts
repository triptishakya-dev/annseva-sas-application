import { NextResponse, type NextRequest } from 'next/server';
import {
  csrfForbiddenResponse,
  forwardAuthPost,
  isSameOriginRequest,
} from '@/lib/auth-bff';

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
  return forwardAuthPost('/api/v1/auth/register', body);
}
