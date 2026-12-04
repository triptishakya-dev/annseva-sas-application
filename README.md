# AnnaConnect

A community platform for discovering Bhandaras, Langars and free meals. **Phase 1 foundation only.** Authentication and food-discovery workflows are intentionally not implemented yet.

## Included

- pnpm monorepo: Next.js App Router web, Express TypeScript API, shared Zod contracts and Prisma package.
- 21 related PostgreSQL entities with UUID keys, PostGIS geography, GiST spatial index, foreign keys, uniqueness and database constraints.
- Versioned initial migration and repeatable, clearly fictional demo seed; no default login credentials.
- API liveness/readiness, validated environment, security headers, CORS, rate limits, structured errors and graceful shutdown.
- Responsive introduction and real API/dependency status panel.
- Docker Compose: web, API, migration job, PostgreSQL/PostGIS, Redis, local MinIO and private bucket initialization; persistent volumes and health checks.
- Vitest/Supertest checks plus actual spatial/constraint database verification.

## Start locally

Requires Node 22.12+ (22 or 24), pnpm 11.25.0 and Docker Desktop/Linux containers.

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

Web: http://localhost:3200 · API readiness: http://localhost:4200/api/v1/health/ready · MinIO console: http://localhost:19001 . Local database uses 55432 and Redis uses 16379. Dedicated ports avoid conflicts with other projects.

## Verify

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm --filter @annaconnect/database db:verify
pnpm verify:http
```

For an entirely containerized run: `pnpm docker:up`. Check `docker compose ps -a`; migration and bucket initialization should exit successfully. To add demo data: `docker compose run --rm migrate pnpm db:seed`.

## Structure and documentation

`apps/web` owns UI, `apps/api` owns HTTP/runtime services, `packages/database` owns schema/migrations, `packages/shared` owns contracts, `packages/config` owns strict TypeScript defaults, `infrastructure` owns service builds, and `scripts` owns local setup.

- [Architecture, system diagram and development sequence](docs/architecture.md)
- [Complete database tables, relationships and Mermaid ERD](docs/database-schema.md)
- [Installation, variables, migration/seed commands and troubleshooting](docs/setup-guide.md)
- [Implemented API endpoints and response envelopes](docs/api-documentation.md)
- [Container deployment and production boundaries](docs/deployment.md)
- [Phase 1 user guide](docs/user-guide.md)
- [Phase 1 verification results and resolved environment issues](docs/phase-1-verification.md)

Keep `.env` private. The setup script generates secrets and preserves existing configuration. Demo data represents no real food service. MinIO Community is archived and now source-only, so the local image builds from a pinned upstream release; use a maintained S3 service for production. Phase 9 adds production CI/CD, Kubernetes and monitoring after the application features and security work are verified.
