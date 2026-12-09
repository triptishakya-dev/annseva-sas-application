import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';

const LATENCY_BUCKETS = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];

function escapeLabel(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
}

function normalizeRouteLabel(path: string): string {
  return path
    .replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      ':id',
    )
    .slice(0, 120);
}

/** Lightweight Prometheus exposition registry for API HTTP and process metrics. */
export function createMetricsRegistry() {
  const requestCounts = new Map<string, number>();
  const bucketCounts = new Array<number>(LATENCY_BUCKETS.length + 1).fill(0);
  let durationSumSeconds = 0;
  let durationCount = 0;

  function record(
    method: string,
    route: string,
    status: number,
    durationSec: number,
  ) {
    const key = `${method}|${route}|${status}`;
    requestCounts.set(key, (requestCounts.get(key) ?? 0) + 1);

    durationCount += 1;
    durationSumSeconds += durationSec;
    for (let i = 0; i < LATENCY_BUCKETS.length; i++) {
      if (durationSec <= LATENCY_BUCKETS[i]!) {
        bucketCounts[i] = (bucketCounts[i] ?? 0) + 1;
      }
    }
    bucketCounts[LATENCY_BUCKETS.length] =
      (bucketCounts[LATENCY_BUCKETS.length] ?? 0) + 1;
  }

  const middleware: RequestHandler = (req, res, next) => {
    if (req.path === '/metrics') {
      next();
      return;
    }
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const elapsedSec = Number(process.hrtime.bigint() - start) / 1e9;
      const route = normalizeRouteLabel(req.path || '/');
      record(req.method, route, res.statusCode, elapsedSec);
    });
    next();
  };

  function renderPrometheusText(): string {
    const lines: string[] = [
      '# HELP annaconnect_http_requests_total Total HTTP requests handled by AnnaConnect API.',
      '# TYPE annaconnect_http_requests_total counter',
    ];

    for (const [key, count] of requestCounts.entries()) {
      const [method = 'GET', route = '/', status = '200'] = key.split('|');
      lines.push(
        `annaconnect_http_requests_total{method="${escapeLabel(method)}",route="${escapeLabel(route)}",status="${escapeLabel(status)}"} ${count}`,
      );
    }

    lines.push(
      '# HELP annaconnect_http_request_duration_seconds HTTP request duration in seconds.',
      '# TYPE annaconnect_http_request_duration_seconds histogram',
    );
    for (let i = 0; i < LATENCY_BUCKETS.length; i++) {
      lines.push(
        `annaconnect_http_request_duration_seconds_bucket{le="${LATENCY_BUCKETS[i]}"} ${bucketCounts[i] ?? 0}`,
      );
    }
    lines.push(
      `annaconnect_http_request_duration_seconds_bucket{le="+Inf"} ${bucketCounts[LATENCY_BUCKETS.length] ?? 0}`,
      `annaconnect_http_request_duration_seconds_sum ${durationSumSeconds.toFixed(6)}`,
      `annaconnect_http_request_duration_seconds_count ${durationCount}`,
      '# HELP annaconnect_process_uptime_seconds Node.js process uptime in seconds.',
      '# TYPE annaconnect_process_uptime_seconds gauge',
      `annaconnect_process_uptime_seconds ${process.uptime().toFixed(2)}`,
      '# HELP annaconnect_process_resident_memory_bytes Process resident set size in bytes.',
      '# TYPE annaconnect_process_resident_memory_bytes gauge',
      `annaconnect_process_resident_memory_bytes ${process.memoryUsage().rss}`,
      '',
    );

    return lines.join('\n');
  }

  return { middleware, renderPrometheusText };
}

export function isMetricsAuthorized(
  authHeader: string | undefined,
  expectedToken: string | undefined,
): boolean {
  if (!expectedToken) return true;
  if (!authHeader) return false;
  const [scheme, token] = authHeader.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(expectedToken);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
