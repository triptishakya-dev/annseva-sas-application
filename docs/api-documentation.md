# Phase 1 API

Base URL: http://localhost:4200/api/v1 . Only health endpoints exist in Phase 1. Domain APIs begin in Phase 2 and later.

| Endpoint          | Purpose                            | Response                        |
| ----------------- | ---------------------------------- | ------------------------------- |
| GET /health/live  | Process liveness                   | 200                             |
| GET /health/ready | PostGIS, Redis PING, S3 HeadBucket | 200 if all ready; 503 otherwise |

Success envelope: `{ "data": ..., "requestId": "uuid" }`. Error envelope: `{ "error": { "code": "NOT_FOUND", "message": "Route not found." }, "requestId": "uuid" }`. Request ID is also sent as X-Request-Id.

Readiness includes booleans for database, redis and storage, without raw upstream errors. CORS permits the configured web origin. JSON is limited to 64 KB; request limits are 120 requests/minute/IP per process. Reverse proxies must receive an explicit trusted-proxy configuration before deployment. Do not globally enable trust proxy.

The web exposes GET /health for its own liveness and GET /api/health as a server-side readiness proxy. Domain OpenAPI documentation will be added alongside implemented routes, rather than advertising unimplemented endpoints.
