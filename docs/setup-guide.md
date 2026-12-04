# Local setup

Prerequisites: Node 22.12+ (22 or 24), pnpm 11.25.0, Docker Engine/Desktop with Linux containers and Compose v2. Keep sufficient Docker memory for a first MinIO source build. Commands run at the repository root.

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

Visit http://localhost:3200 and http://localhost:3200/api-status . API readiness: http://localhost:4200/api/v1/health/ready . MinIO console: http://localhost:19001 using local credentials from `.env`.

The seed is safe to repeat. It creates a fictional organiser with no usable password, four categories, three food items and one completed 2025 demo event. It never advertises a live food service or creates an administrator. Production seeding is refused unless ALLOW_DEMO_SEED=true is explicitly set.

## Environment

`.env.example` documents all Phase 1 variables. `setup-env.mjs` generates independent random database, Redis and storage secrets and preserves an existing `.env`. Never commit `.env` or print its contents into logs. No third-party API key is needed in Phase 1. Secrets must be URL-encoded when manually constructing connection strings; generated hexadecimal secrets are URL-safe.

The root `.env` is explicitly loaded by API development and Prisma scripts. Next.js uses API_INTERNAL_URL; it defaults to the local API in development and is passed to the container at runtime. There are no NEXT_PUBLIC secrets.

Ports: web 3200, API 4200, database 55432, Redis 16379, S3 19000, storage console 19001. Compose uses internal service ports for database/Redis/storage. If changing host ports, update `.env`, Compose and dev scripts together.

## Verification

```sh
pnpm --filter @annaconnect/database db:validate
pnpm db:migrate
pnpm db:seed
pnpm db:seed
pnpm typecheck
pnpm lint
pnpm test
pnpm build
docker compose ps -a
pnpm verify:http
```

Run `pnpm --filter @annaconnect/database db:verify` for actual spatial/constraint assertions against the seeded local database. Unit/API tests do not require running infrastructure; database verification does. Tests use loopback HTTP; restricted execution sandboxes may require local-network permission. Turbopack CSS workers also use loopback connections.

`pnpm services:down` stops this project's services and preserves data. Do not delete volumes to solve ordinary connection problems. Changing database passwords after a volume has been initialized does not change the database role password; rotate it intentionally or use the existing matching credentials.

Build services sequentially on memory-constrained Docker Desktop installations: `docker compose build minio`, then `docker compose build api`, then `docker compose build web`. The MinIO source compiler is capped at one process with a 512 MiB Go heap target. The complete stack needs memory in addition to other running projects.

During initial verification on this machine, Docker stalled and interrupted PostgreSQL initialization. The original `annaconnect_postgres-data` volume was preserved; Compose uses `annaconnect_postgres-data-v2`. The new cluster's missing empty application database was created before migrations. No data volume was deleted. PostgreSQL health now executes SQL against the application database to detect incomplete initialization.

For schema edits use `pnpm --filter @annaconnect/database exec dotenv -e ../../.env -- prisma migrate dev --name descriptive_name` against a development database with shadow-database privileges. Review the SQL, preserve PostGIS extension/index/CHECK constraints, and commit migrations. Deploy uses `pnpm db:migrate`, never `db push`.
