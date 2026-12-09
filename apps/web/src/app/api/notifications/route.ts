import type { NextRequest } from 'next/server';
import { forwardJsonProxy } from '@/lib/auth-bff';

export async function GET(request: NextRequest) {
  const qs = request.nextUrl.searchParams.toString();
  const path = qs ? `/api/v1/notifications?${qs}` : '/api/v1/notifications';
  return forwardJsonProxy(request, path, { requireAuth: true });
}
