export async function GET() {
  try {
    const response = await fetch(
      `${process.env.API_INTERNAL_URL || 'http://localhost:4200'}/api/v1/health/ready`,
      { cache: 'no-store', signal: AbortSignal.timeout(8000) },
    );
    return Response.json(await response.json(), {
      status: response.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return Response.json(
      { error: { code: 'API_UNAVAILABLE', message: 'API unavailable.' } },
      { status: 503 },
    );
  }
}
