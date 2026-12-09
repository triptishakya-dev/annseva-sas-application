import type { NextRequest } from 'next/server';
import {
  csrfForbiddenResponse,
  forwardJsonProxy,
  isSameOriginRequest,
} from '@/lib/auth-bff';

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return csrfForbiddenResponse();
  return forwardJsonProxy(request, '/api/v1/notifications/read-all', {
    method: 'POST',
    requireAuth: true,
  });
}
