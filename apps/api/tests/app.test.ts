import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
const health = {
  status: 'ok' as const,
  service: 'annaconnect-api' as const,
  checks: { database: true, redis: true, storage: true },
};
describe('foundation API', () => {
  const app = createApp({
    origin: 'http://localhost:3200',
    health: async () => health,
  });
  it('has liveness and security headers', async () => {
    const res = await request(app).get('/api/v1/health/live');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body.requestId).toBeTruthy();
  });
  it('fails readiness when a required dependency is unhealthy', async () => {
    const unhealthy = createApp({
      origin: 'http://localhost:3200',
      health: async () => ({
        ...health,
        status: 'degraded',
        checks: { ...health.checks, database: false },
      }),
    });
    expect((await request(unhealthy).get('/api/v1/health/ready')).status).toBe(
      503,
    );
  });
  it('returns structured 404 and rejects malformed JSON without leaking errors', async () => {
    expect((await request(app).get('/api/v1/admin/users')).status).toBe(404);
    const res = await request(app)
      .post('/api/v1/anything')
      .set('Content-Type', 'application/json')
      .send('{broken');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    expect(res.body).not.toHaveProperty('stack');
  });
  it('does not expose secrets in environment validation errors', () => {
    expect(() => parseEnv({ S3_SECRET_KEY: 'private' })).toThrow(
      'Invalid environment variables:',
    );
    try {
      parseEnv({ S3_SECRET_KEY: 'private' });
    } catch (error) {
      expect(String(error)).not.toContain('private');
    }
  });
  it('exposes Prometheus metrics and enforces optional METRICS_TOKEN', async () => {
    await request(app).get('/api/v1/health/live');
    const metricsRes = await request(app).get('/metrics');
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.headers['content-type']).toContain('text/plain');
    expect(metricsRes.text).toContain('annaconnect_http_requests_total');
    expect(metricsRes.text).toContain('annaconnect_process_uptime_seconds');

    const protectedApp = createApp({
      origin: 'http://localhost:3200',
      health: async () => health,
      metricsToken: 'prometheus-scrape-secret-token-32',
    });
    expect((await request(protectedApp).get('/metrics')).status).toBe(401);
    expect(
      (
        await request(protectedApp)
          .get('/metrics')
          .set('Authorization', 'Bearer prometheus-scrape-secret-token-32')
      ).status,
    ).toBe(200);
  });
});
