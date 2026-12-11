# AnnaConnect API Documentation

Base URL: `http://localhost:4200/api/v1` (plus `GET /metrics` at the API root).

Success envelope: `{ "data": ..., "requestId": "uuid" }`  
Error envelope: `{ "error": { "code": "...", "message": "..." }, "requestId": "uuid" }`  
Correlation header: `X-Request-Id`

## Health & Observability

| Endpoint                   | Auth                            | Purpose                                                                                |
| -------------------------- | ------------------------------- | -------------------------------------------------------------------------------------- |
| `GET /api/v1/health/live`  | Public                          | Process liveness (`200`)                                                               |
| `GET /api/v1/health/ready` | Public                          | Checks PostGIS, Redis `PING`, and S3 `HeadBucket` (`200` / `503`)                      |
| `GET /metrics`             | Optional `METRICS_TOKEN` Bearer | Prometheus exposition metrics (`http_requests_total`, duration histogram, uptime, RSS) |

Web health endpoints: `GET /health` (Next.js liveness) and `GET /api/health` (server-side API readiness proxy).

## Authentication & RBAC (`/api/v1/auth`)

- `POST /auth/register` — Register `USER` or `ORGANISER` (rejects `ADMIN` self-registration).
- `POST /auth/login` — Authenticate email/password and issue access JWT + refresh token.
- `POST /auth/refresh` — Rotate refresh token; revokes token family on reuse.
- `POST /auth/logout` — Revoke current refresh token.
- `POST /auth/logout-all` — Revoke all active refresh tokens for the authenticated user.
- `GET /auth/me` — Return authenticated user profile, roles, and organiser status.

## Events, Discovery, Images & Availability (`/api/v1/events`)

- `GET /events` — Parameterized PostGIS radius search (`latitude`, `longitude`, `radiusKm`) and filters (`q`, `city`, `categorySlug`, `diet`, `availability`, `includeDemo`, `includeCompleted`, `limit`).
- `GET /events/categories` — List seeded event categories.
- `GET /events/mine` — (`ORGANISER` / `ADMIN`) List events owned by the signed-in organiser.
- `GET /events/favourites` — (`USER`+) List saved favourite events.
- `POST /events` — (`ORGANISER` / `ADMIN`) Create draft or published event with menu items and coordinates.
- `GET /events/:id` — Get public event details (or owner draft) and log deduplicated daily view.
- `PATCH /events/:id` — (`ORGANISER` owner / `ADMIN`) Update event details, coordinates, servings, or menu.
- `POST /events/:id/publish` — (`ORGANISER` owner / `ADMIN`) Publish a draft event and enqueue nearby alerts.
- `POST /events/:id/cancel` — (`ORGANISER` owner / `ADMIN`) Cancel an event and notify watchers.
- `POST /events/:id/images` — (`ORGANISER` owner / `ADMIN`) Upload `JPEG`/`PNG`/`WebP` (`<= 5 MB`) with magic-byte verification to private S3 storage.
- `GET /events/:id/images/:imageId` — Stream event photo (`PUBLISHED`/`COMPLETED` public; `DRAFT` owner-only).
- `DELETE /events/:id/images/:imageId` — (`ORGANISER` owner / `ADMIN`) Remove photo from DB and S3.
- `POST /events/:id/favourite` & `DELETE /events/:id/favourite` — Toggle user favourite.
- `GET /events/:id/availability` — Get current status, `isFresh` (30m TTL + `PUBLISHED` + `endsAt > now`), organiser history, and recent visitor summary.
- `POST /events/:id/availability` — (`ORGANISER` owner / `ADMIN`) Record `EventAvailabilityUpdate`, broadcast over Socket.IO, and notify watchers.
- `POST /events/:id/confirmations` — (`USER`+) Submit community visitor report (5-minute cooldown; never overwrites organiser availability).
- `POST /events/:id/reports` — (`USER`+) Flag an event for moderator review.

## Socket.IO Realtime Events

- Rooms: `discover:join` / `discover:leave`, `event:join` / `event:leave` (validated UUID).
- Server broadcasts: `availability:updated`, `availability:visitor-report`.

## Dashboards & Admin Moderation (`/api/v1/dashboard`, `/api/v1/admin`)

- `GET /dashboard/organiser` — (`ORGANISER` / `ADMIN`) Per-event views, favourites, updates, open reports, and totals.
- `POST /dashboard/organiser/verification` — (`ORGANISER` / `ADMIN`) Submit organiser verification evidence.
- `GET /admin/overview` — (`ADMIN`) Platform metrics and recent `AdminAuditLog` entries.
- `GET /admin/verifications` & `POST /admin/verifications/:id/review` — (`ADMIN`) Approve or reject organiser verification.
- `GET /admin/reports` & `POST /admin/reports/:id/moderate` — (`ADMIN`) Resolve or dismiss reports (with optional event cancellation).
- `GET /admin/users` & `PATCH /admin/users/:id/status` — (`ADMIN`) List users and suspend/reactivate accounts.

## Notifications (`/api/v1/notifications`)

- `GET /notifications` — List in-app alerts and unread count (`?unreadOnly=true`).
- `POST /notifications/:id/read` & `POST /notifications/read-all` — Mark alert(s) read.
- `GET /notifications/preferences` & `PATCH /notifications/preferences` — Manage `inApp`, `email`, `nearbyEvents`, `availabilityChanges`, and `city`.
- `GET /notifications/devices`, `POST /notifications/devices`, `DELETE /notifications/devices/:id` — Manage push device tokens.

## Community reviews

- `GET /api/v1/reviews`: public list of the 12 most recent reviews from active members, with `total` and `averageRating` across all active-member reviews. Public records contain only the profile display name, rating, comment, ID, and creation date.
- `GET /api/v1/reviews/mine`: authenticated member's review, or `null`.
- `POST /api/v1/reviews`: authenticated, active members submit `{ "rating": 5, "comment": "A welcoming community experience." }`. Rating must be an integer from 1–5; trimmed comments must have 10–1000 characters. A unique user constraint means subsequent submissions update the member's existing review. The server derives the author from the authenticated account.

The frontend proxies these through `/api/reviews` and `/api/reviews/mine`, using the existing cookie session and same-origin checks. Run `pnpm db:migrate` when updating an existing checkout.

With the local web/API/services running, verify database persistence and web authentication/CSRF using `pnpm --filter @annaconnect/api exec dotenv -e ../../.env -- tsx ../../scripts/verify-community-reviews.ts`. The check creates and removes a temporary fictional account and review.

The homepage food gallery includes credited Unsplash inspiration photos and up to six photos from publicly discoverable meal listings. Organisers add their own photos through the existing event creation/edit wizard; draft/private photos are not included.
