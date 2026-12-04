# Architecture and Phase 1 boundaries

AnnaConnect is a pnpm workspace with independently deployable Next.js and Express applications. Phase 1 establishes runtime, dependency checks, contracts, persistence, migrations, demo data and local containers. It deliberately does not expose authentication, event CRUD, discovery, dashboards or uploads. Requests to those APIs return 404 until their phases are implemented.

```mermaid
flowchart LR
  Browser --> Web[Next.js App Router :3200]
  Web --> API[Express /api/v1 :4200]
  API --> DB[PostgreSQL 16 + PostGIS]
  API --> Redis[Redis 7]
  API --> Storage[S3 interface / local MinIO]
  Shared[Shared Zod contracts] -.-> Web
  Shared -.-> API
  Prisma[Prisma schema + SQL migrations] -.-> DB
```

## Directory responsibilities

```text
apps/web/
  src/app/                  App Router pages, layout, health proxy
  src/components/           Reusable service status component
  public/                   Static assets
  Dockerfile                Standalone Next.js runtime
apps/api/
  src/config/               Validated server environment
  src/services/             Database, Redis and S3 health adapters
  src/app.ts                Express composition, security headers, errors
  src/server.ts             Listener and graceful shutdown
  tests/                    Supertest boundary tests
  scripts/                  Private bucket initialization
packages/database/
  prisma/schema.prisma      21 related domain entities
  prisma/migrations/        Versioned SQL and PostGIS constraints
  prisma/seed.ts            Idempotent fictional development fixtures
  src/index.ts              Shared server-only Prisma client
packages/shared/src/        Zod contracts and availability freshness policy
packages/config/           Strict shared TypeScript configuration
infrastructure/minio/      Pinned upstream source build
scripts/                   Local credential setup
docs/                      Architecture, ERD, setup, API and deployment notes
```

Feature-specific directories are introduced with working implementations, rather than empty controllers. Subsequent API modules separate route validation, service policy and database access. No database package is imported into the browser. The web health proxy exposes only boolean service results, never credentials or database errors.

## Decisions

- Keep the repository's Next.js 16.5 / React 19.3 stack; consult installed framework documentation before changes.
- Prisma 6.19 is pinned for its established datasource/migration workflow. PostgreSQL geography is intentionally an Unsupported Prisma field; use parameterized SQL for spatial writes/queries. GiST indexing and CHECK constraints live in SQL migrations.
- All domain identifiers are UUIDs; join tables also have UUID identifiers plus composite uniqueness. Times use timestamptz; events retain a display timezone.
- Historical records restrict deletion. Account suspension and event cancellation preserve moderation records. Privacy erasure needs an explicit anonymization/retention policy before production.
- Visitor confirmations never overwrite organiser availability. A shared 30-minute freshness helper rejects stale and future timestamps; future event services must combine this with event timing/status.
- Rate limiting is process-local in Phase 1. Redis-backed distributed limits, auth, CSRF policy, uploads, queues and socket authentication belong to later phases.
- MinIO is local development storage, built from a pinned upstream source release because the original image is unavailable. The upstream community repository is archived: https://github.com/minio/minio . Production storage should use a maintained S3-compatible service.
- Containers bind host ports to loopback and use non-root application users. Local credentials are generated, never committed. The API image retains migration tooling for the Phase 1 migration job; further production image hardening is Phase 9.

## Development sequence

1. Foundation (this phase): workspace, schema, migrations, fixtures, health endpoints, Compose, checks.
2. Authentication: password hashing, token rotation/revocation, RBAC and protected routes.
3. Event management: validated wizard, drafts, publishing, menu and secure image handling.
4. Discovery: parameterized PostGIS search, filters, Leaflet and event details.
5. Availability: organiser history, Socket.IO, community confirmations and stale-state handling.
6. Dashboards: authorisation-tested organiser and admin workflows, reliable analytics.
7. Notifications: preferences, in-app records, email adapters and BullMQ jobs.
8. Security and end-to-end testing of the implemented workflows.
9. Production deployment, Kubernetes, CI/CD and monitoring.

Phase 2 must wait for verified Phase 1 services, migration, seed, build and checks.
