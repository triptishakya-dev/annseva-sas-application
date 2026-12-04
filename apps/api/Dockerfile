FROM node:22.21.1-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@11.25.0
WORKDIR /workspace
COPY . .
RUN pnpm install --frozen-lockfile --filter @annaconnect/api... --filter anna-connect
RUN pnpm db:generate && pnpm --filter @annaconnect/shared build && pnpm --filter @annaconnect/database build && pnpm --filter @annaconnect/api build
USER node
EXPOSE 4200
CMD ["pnpm", "--filter", "@annaconnect/api", "start"]
