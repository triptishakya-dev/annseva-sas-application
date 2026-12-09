# Deployment Guide

## 1. Local Container Stack (Docker Compose)

```sh
node scripts/setup-env.mjs
pnpm docker:up
docker compose ps -a
docker compose run --rm migrate pnpm db:seed
```

- `apps/api/Dockerfile` defines three stages: `build`, `tools` (used by `migrate` and `minio-init`), and hardened `runtime` (non-root `USER node`, `NODE_ENV=production`, `HEALTHCHECK`, minimal compiled artifacts).
- `apps/web/Dockerfile` builds Next.js `output: 'standalone'` and runs as non-root `USER node` with a `HEALTHCHECK`.
- Application containers bind exclusively to `127.0.0.1` in `docker-compose.yml`.

## 2. CI/CD Pipeline (GitHub Actions)

[.github/workflows/ci.yml](file:///c:/Users/Nikhi/Desktop/bhandara/.github/workflows/ci.yml) runs on pushes and pull requests to `main`:
1. Installs dependencies (`pnpm install --frozen-lockfile`) and generates Prisma client.
2. Builds `@annaconnect/shared` and `@annaconnect/database`.
3. Runs `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build`.
4. Builds production Docker images (`migrate`, `api`, `web`).

## 3. Kubernetes & TLS Ingress

Manifests live under [infrastructure/k8s](file:///c:/Users/Nikhi/Desktop/bhandara/infrastructure/k8s):
- [namespace.yaml](file:///c:/Users/Nikhi/Desktop/bhandara/infrastructure/k8s/namespace.yaml) — `annaconnect` namespace.
- [configmap.yaml](file:///c:/Users/Nikhi/Desktop/bhandara/infrastructure/k8s/configmap.yaml) — Non-secret environment config (`TRUST_PROXY=1`, `WEB_ORIGIN`, etc.).
- [secret.example.yaml](file:///c:/Users/Nikhi/Desktop/bhandara/infrastructure/k8s/secret.example.yaml) — Secret template (populate via SealedSecrets, External Secrets, or vault; never commit real credentials).
- [migrate-job.yaml](file:///c:/Users/Nikhi/Desktop/bhandara/infrastructure/k8s/migrate-job.yaml) — Pre-deploy Prisma migration Job.
- [api-deployment.yaml](file:///c:/Users/Nikhi/Desktop/bhandara/infrastructure/k8s/api-deployment.yaml) & [web-deployment.yaml](file:///c:/Users/Nikhi/Desktop/bhandara/infrastructure/k8s/web-deployment.yaml) — Non-root pods (`allowPrivilegeEscalation: false`, dropped capabilities, resource limits, liveness/readiness probes).
- [ingress.yaml](file:///c:/Users/Nikhi/Desktop/bhandara/infrastructure/k8s/ingress.yaml) — NGINX TLS Ingress (`cert-manager` + WebSocket timeouts for `/socket.io`).
- [hpa.yaml](file:///c:/Users/Nikhi/Desktop/bhandara/infrastructure/k8s/hpa.yaml) — CPU-based HorizontalPodAutoscalers.

## 4. Monitoring (Prometheus & Grafana)

- API exposes Prometheus metrics at `GET /metrics` (protected by optional `METRICS_TOKEN` Bearer auth).
- [infrastructure/monitoring/prometheus.yml](file:///c:/Users/Nikhi/Desktop/bhandara/infrastructure/monitoring/prometheus.yml) configures scraping of `annaconnect-api:4200/metrics`.
- [infrastructure/monitoring/grafana-dashboard.json](file:///c:/Users/Nikhi/Desktop/bhandara/infrastructure/monitoring/grafana-dashboard.json) provides request rate, p95 latency, memory, and uptime panels.
