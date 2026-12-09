FROM node:22.21.1-bookworm-slim AS build
RUN npm install -g pnpm@11.25.0
WORKDIR /workspace
COPY . .
RUN pnpm install --frozen-lockfile --filter @annaconnect/web... --filter anna-connect
RUN pnpm --filter @annaconnect/shared build && pnpm --filter @annaconnect/web build
FROM node:22.21.1-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=node:node /workspace/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /workspace/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /workspace/apps/web/public ./apps/web/public
USER node
EXPOSE 3200
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://localhost:3200/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
