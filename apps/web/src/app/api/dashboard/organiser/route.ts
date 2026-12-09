import type { NextRequest } from 'next/server';
import { forwardJsonProxy } from '@/lib/auth-bff';

export async function GET(request: NextRequest) {
  return forwardJsonProxy(request, '/api/v1/dashboard/organiser', {
    requireAuth: true,
  });
}
