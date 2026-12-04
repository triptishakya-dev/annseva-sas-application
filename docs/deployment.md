# Phase 1 container deployment

```sh
node scripts/setup-env.mjs
pnpm docker:up
docker compose ps -a
docker compose run --rm migrate pnpm db:seed
```

Compose waits for PostGIS readiness, applies versioned migrations, initializes a private MinIO bucket, then starts API and web. Migrate and minio-init are one-shot containers and should exit with code 0. Other services should be healthy. Application containers run as non-root users. PostgreSQL, Redis and MinIO use named persistent volumes.

The first build downloads npm/Go dependencies and compiles local MinIO from the pinned official source release; expect a slower first build. Mirror reviewed images and source artifacts in a controlled registry for reliable production builds.

This is a development foundation, not a production launch configuration. Production requires TLS ingress, managed secrets and rotation, backups with tested restore, a maintained S3 provider, deployment migrations with least privilege, retention policy, dependency/security review, distributed rate limiting and the remaining application phases. Kubernetes, GitHub Actions, Prometheus and Grafana are scheduled for Phase 9. No production credentials or placeholder deployments are committed.
