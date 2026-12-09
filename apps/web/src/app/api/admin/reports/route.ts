import type { NextRequest } from 'next/server';
import { forwardJsonProxy } from '@/lib/auth-bff';

export async function GET(request: NextRequest) {
  const qs = request.nextUrl.searchParams.toString();
  const path = qs ? `/api/v1/admin/reports?${qs}` : '/api/v1/admin/reports';
  return forwardJsonProxy(request, path, { requireAuth: true });
}
