# AnnaConnect

A community platform for discovering Bhandaras, Langars, and free community meals.

> **Status — Phases 1–9 Implemented:** AnnaConnect is a complete full-stack platform with monorepo infrastructure, PostgreSQL/PostGIS migrations & seeds, JWT/refresh-rotation RBAC auth, 3-step event creation & private S3 photo uploads, PostGIS radius discovery with Leaflet maps, Socket.IO real-time availability, organiser/admin moderation dashboards, BullMQ + email notifications, security/E2E test suites, CI/CD, Kubernetes TLS manifests, and Prometheus/Grafana monitoring.

---

## System Architecture

AnnaConnect is structured as a `pnpm` monorepo with independently deployable web (`@annaconnect/web`) and API (`@annaconnect/api`) applications backed by PostgreSQL/PostGIS, Redis, and S3-compatible object storage.

```mermaid
flowchart LR
  Browser["Browser"] -->|":3200"| Web["apps/web\nNext.js 16.5 App Router"]
  Web -->|"API_INTERNAL_URL\nGET /api/health proxy"| API["apps/api\nExpress 5.1 (/api/v1)"]
  API -->|"@annaconnect/database\nPrisma 6.19"| DB["PostgreSQL 16 + PostGIS 3.5\n:55432 -> :5432"]
  API -->|"redis 5.9"| Redis["Redis 7.4.2\n:16379 -> :6379"]
  API -->|"@aws-sdk/client-s3"| Storage["Local MinIO (S3)\n:19000 / Console :19001"]
  Shared["@annaconnect/shared\nZod schemas & freshness helper"] -.-> Web
  Shared -.-> API
  Config["@annaconnect/config\nStrict TS base config"] -.-> Web
  Config -.-> API
  Config -.-> Shared
  Config -.-> DBPkg["packages/database"]
```

### Key Architectural Boundaries

- **Web (`apps/web`)**: Renders the UI using Next.js App Router (`output: 'standalone'`, `cacheComponents: true`, `partialPrefetching: true`) and `@tanstack/react-query`. Browser code never imports `@annaconnect/database` or receives backend credentials. The server-side `/api/health` route proxies API readiness and surfaces only boolean service checks (`database`, `redis`, `storage`).
- **API (`apps/api`)**: Express 5 HTTP service exposing `/api/v1/health/live` and `/api/v1/health/ready`, configured with `helmet` security headers, `cors` restricted to `WEB_ORIGIN`, process-local rate limiting (`120` requests/minute/IP), `64kb` JSON payload cap, `X-Request-Id` correlation headers, structured JSON error envelopes, and graceful `SIGTERM`/`SIGINT` shutdown. Unimplemented domain routes return `404`.
- **Database (`packages/database`)**: Server-only Prisma 6.19 client (`database`) and versioned SQL migrations targeting PostgreSQL 16 with PostGIS 3.5. Spatial columns use `Unsupported("geography(Point, 4326)")` with a GiST index (`events_location_gist`), SQL `CHECK` constraints, and restricted deletion on historical parent records.
- **Shared Contracts (`packages/shared`)**: Exports shared Zod schemas (`coordinatesSchema`, `availabilitySchema`, `roleSchema`, `healthSchema`), API response envelope types (`ApiResponse<T>`), and the 30-minute availability freshness helper (`isAvailabilityFresh`).
- **Storage (`infrastructure/minio` & `apps/api/scripts/init-storage.mjs`)**: Local MinIO image compiled from pinned upstream source (`RELEASE.2025-10-15T17-29-55Z`), with a one-shot initialization job ensuring the private `annaconnect-events` bucket exists (`HeadBucket` / `CreateBucket`).

---

## Tech Stack

| Layer | Technology / Versions |
| --- | --- |
| **Runtime & Workspace** | Node.js `>=22.12 <25`, `pnpm@11.25.0`, TypeScript `5.9.3` |
| **Frontend (`@annaconnect/web`)** | Next.js `16.5.0`, React `19.3.1`, `@tanstack/react-query` `5.90.10`, Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`) |
| **Backend (`@annaconnect/api`)** | Express `5.1.0`, `helmet` `8.1.0`, `cors` `2.8.5`, `express-rate-limit` `8.2.1`, `zod` `3.25.76`, `redis` `5.9.0`, `@aws-sdk/client-s3` `3.922.0` |
| **Database & ORM (`@annaconnect/database`)** | PostgreSQL `16` + PostGIS `3.5` (`postgis/postgis:16-3.5`), Prisma `6.19.0` |
| **Cache & Storage** | Redis `7.4.2-alpine`, MinIO (`RELEASE.2025-10-15T17-29-55Z` source build) |
| **Testing & Tooling** | Vitest `3.2.4`, Supertest `7.1.4`, ESLint `9.39.1`, Prettier `3.6.2` |

---

## Repository Structure

```text
.
├── apps/
│   ├── api/                        # Express 5 REST API (@annaconnect/api)
│   │   ├── src/
│   │   │   ├── config/env.ts       # Zod-validated environment parser (parseEnv)
│   │   │   ├── services/health.ts  # PostGIS, Redis PING, and S3 HeadBucket checks
│   │   │   ├── app.ts              # Express middleware, health routes, error handling
│   │   │   └── server.ts           # HTTP server & graceful shutdown
│   │   ├── scripts/init-storage.mjs# One-shot private S3 bucket initializer
│   │   ├── tests/app.test.ts       # Vitest + Supertest API boundary tests
│   │   └── Dockerfile              # Non-root API & migration runtime image
│   └── web/                        # Next.js 16.5 App Router (@annaconnect/web)
│       ├── src/
│       │   ├── app/
│       │   │   ├── page.tsx        # Phase 1 landing page & embedded health panel
│       │   │   ├── api-status/     # Dedicated infrastructure status page
│       │   │   ├── api/health/     # Server-side readiness proxy to API
│       │   │   └── health/         # Web process liveness endpoint
│       │   └── components/
│       │       └── service-health.tsx # Client health panel using React Query + Zod
│       ├── next.config.ts          # Standalone output, transpilePackages, Turbopack
│       └── Dockerfile              # Non-root standalone Next.js runtime image
├── packages/
│   ├── config/                     # Shared strict TypeScript base (@annaconnect/config)
│   ├── database/                   # Prisma client, schema, migrations & seeds (@annaconnect/database)
│   │   ├── prisma/
│   │   │   ├── schema.prisma       # 21 domain models & enums
│   │   │   ├── migrations/         # Versioned SQL + PostGIS GiST & CHECK constraints
│   │   │   ├── seed.ts             # Idempotent fictional demo seed
│   │   │   └── verify.ts           # Spatial query, index & constraint assertions
│   │   └── src/index.ts            # Exported PrismaClient singleton (database)
│   └── shared/                     # Shared Zod schemas & domain helpers (@annaconnect/shared)
├── infrastructure/
│   └── minio/Dockerfile            # Pinned Go source build for local MinIO
├── scripts/
│   ├── setup-env.mjs               # Generates local .env with random hex secrets
│   ├── start-web.mjs               # Copies static/public assets & starts standalone Next.js
│   └── verify-http.mjs             # Live HTTP smoke test against web & API endpoints
├── docs/                           # Architecture, schema ERD, setup, API & deployment docs
├── docker-compose.yml              # Full local stack (postgres, redis, minio, jobs, api, web)
├── pnpm-workspace.yaml             # Workspace packages (apps/*, packages/*)
└── .env.example                    # Documented Phase 1 environment variables
```

---

## Database Architecture

`packages/database/prisma/schema.prisma` defines **21 UUID-keyed entities** with `timestamptz(3)` timestamps and explicit foreign-key deletion rules:

- **Accounts & Access**: `User`, `UserProfile`, `Role`, `UserRole`, `RefreshToken`
- **Organisers & Verification**: `OrganiserProfile`, `OrganiserVerification`
- **Events & Food**: `EventCategory`, `Event`, `FoodItem`, `EventFoodItem`, `EventImage`
- **Live Status & Community Signals**: `EventAvailabilityUpdate`, `EventVisitorReport`, `EventFavourite`, `EventView`, `EventReport`
- **Notifications & Auditing**: `Notification`, `NotificationPreference`, `DeviceToken`, `AdminAuditLog`

Key guarantees enforced in SQL migrations:
- PostGIS extension enabled with a `geography(Point, 4326)` `location` column on `events` and a GiST spatial index (`events_location_gist`).
- Case-insensitive email uniqueness and at most one `PENDING` verification per organiser.
- `CHECK` constraints for event time ranges and non-negative serving counts.
- Restricted deletion on historical parent records (`OrganiserProfile`, `Event`, etc.).

---

## Implemented Endpoints (Phase 1)

| Service | Endpoint | Purpose | Response |
| --- | --- | --- | --- |
| **API** | `GET /api/v1/health/live` | Process liveness | `200` with `{ data: { status: 'ok' }, requestId }` |
| **API** | `GET /api/v1/health/ready` | Checks PostGIS (`PostGIS_Version()`), Redis (`PING`), and S3 (`HeadBucket`) | `200` when all pass; `503` (`status: 'degraded'`) otherwise |
| **Web** | `GET /` | Landing page with overview and infrastructure health panel | `200` HTML |
| **Web** | `GET /api-status` | Dedicated connected-services status view | `200` HTML |
| **Web** | `GET /health` | Web process liveness | `200` `{ status: 'ok', service: 'annaconnect-web' }` |
| **Web** | `GET /api/health` | Server-side proxy to `API_INTERNAL_URL/api/v1/health/ready` | `200` / `503` JSON |

---

## Container Architecture & Ports

All host port bindings in `docker-compose.yml` bind exclusively to `127.0.0.1` to avoid public exposure and port conflicts with other local projects:

| Service | Host Port | Container Port | Notes |
| --- | --- | --- | --- |
| `web` | `3200` | `3200` | Next.js standalone server; waits for healthy `api` |
| `api` | `4200` | `4200` | Express API; waits for `migrate`, `redis`, and `minio-init` |
| `postgres` | `55432` | `5432` | `postgis/postgis:16-3.5` with persistent volume `postgres-data-v2` |
| `redis` | `16379` | `6379` | `redis:7.4.2-alpine` with AOF persistence (`redis-data`) and password auth |
| `minio` | `19000` (API) / `19001` (Console) | `9000` / `9001` | Local S3-compatible storage (`minio-data`) |
| `migrate` | — | — | One-shot container running `pnpm db:migrate` |
| `minio-init` | — | — | One-shot container running `scripts/init-storage.mjs` |

---

## Start Locally

Requires **Node.js 22.12+** (22 or 24), **pnpm 11.25.0**, and **Docker Desktop / Linux containers** with Compose v2.

```sh
node scripts/setup-env.mjs
pnpm install --frozen-lockfile
pnpm db:generate
pnpm --filter @annaconnect/shared build
pnpm --filter @annaconnect/database build
pnpm services:up
pnpm db:migrate
pnpm db:seed
pnpm dev
```

- Web: http://localhost:3200
- Service status UI: http://localhost:3200/api-status
- API readiness: http://localhost:4200/api/v1/health/ready
- MinIO console: http://localhost:19001

### Full Containerized Run

```sh
node scripts/setup-env.mjs
pnpm docker:up
docker compose ps -a
docker compose run --rm migrate pnpm db:seed
```

`migrate` and `minio-init` are one-shot jobs and should exit with code `0`; all other services should report `healthy`.

---

## Verification

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm --filter @annaconnect/database db:verify
pnpm verify:http
```

- `pnpm test` runs Vitest unit/Supertest boundary checks without requiring external services.
- `pnpm --filter @annaconnect/database db:verify` validates the seeded demo event, PostGIS radius/distance query, GiST index, `CHECK` constraints, and historical deletion restrictions against the live database.
- `pnpm verify:http` verifies the running web UI, stylesheet loading, liveness routes, dependency readiness, health proxy, and `404` on unimplemented routes.

---

## Development Roadmap (Phases 1–9 Completed)

1. **Foundation**: Monorepo workspace, 21-entity PostGIS schema, SQL migrations, fixtures, health endpoints, Compose, and verification checks.
2. **Authentication**: Scrypt password hashing, JWT + refresh-token rotation/revocation, RBAC (`USER`, `ORGANISER`, `ADMIN`), BFF httpOnly cookies, and protected routes.
3. **Event Management**: 3-step creation/edit wizard, drafts, publishing, cancellation, food menus, and magic-byte-validated private S3 image uploads.
4. **Discovery**: Parameterized PostGIS `ST_DWithin`/`ST_Distance` radius search, filters, interactive Leaflet map, event detail pages, favourites, and daily view tracking.
5. **Real-Time Availability**: Organiser update timeline, Socket.IO rooms (`discover`, `event:<id>`), community visitor confirmations, and 30-minute live freshness checks.
6. **Dashboards**: Organiser analytics & verification submissions (`/dashboard`) and Admin moderation/verification/user-suspension console with `AdminAuditLog` (`/admin`).
7. **Notifications**: Preferences, in-app inbox (`/notifications`), device tokens, console/webhook email adapters, and Redis-backed BullMQ background jobs.
8. **Security & E2E Testing**: API security regression suite, Web BFF CSRF/proxy tests, and full HTTP + Socket.IO E2E workflow tests.
9. **Production Deployment**: GitHub Actions CI, hardened multi-stage containers, Kubernetes manifests, TLS Ingress, HPA, and Prometheus `/metrics` + Grafana monitoring.

---

## Documentation

- [Architecture, system diagram, decisions, and development sequence](docs/architecture.md)
- [Complete database tables, relationships, and Mermaid ERD](docs/database-schema.md)
- [Installation, environment variables, migration/seed commands, and troubleshooting](docs/setup-guide.md)
- [Implemented API endpoints and response envelopes](docs/api-documentation.md)
- [Container deployment and production boundaries](docs/deployment.md)
- [Phase 1 user guide](docs/user-guide.md)
- [Phase 1 verification results and resolved environment issues](docs/phase-1-verification.md)

> **Important notes:** Keep `.env` private and uncommitted (`setup-env.mjs` generates random credentials and preserves existing `.env` files). Demo data is fictional and represents no real food service. MinIO Community is archived and source-only, so local containers build from a pinned upstream release; use a maintained S3-compatible service in production.
