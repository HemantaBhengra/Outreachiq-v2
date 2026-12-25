# One file for all images, because the packages share one lockfile.
#   docker build --target api -t outreachiq-api .
# Targets: api, worker, migrate, web
# Hosts that cannot choose a target, such as Railway, set the SERVICE variable to one.
ARG SERVICE=web

FROM node:24-bookworm-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY api/package.json api/
COPY workers/package.json workers/
COPY frontend/package.json frontend/

# Everything, including build tools. Nothing from here runs in production
# except the migration job.
FROM base AS build
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run db:generate

FROM base AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev --workspace shared --workspace api --workspace workers --no-audit --no-fund
COPY tsconfig.base.json ./
COPY --from=build /app/shared shared
USER node

# Node is started directly, not through npm, so it receives SIGTERM.
FROM runtime AS api
COPY api/tsconfig.json api/
COPY api/src api/src
WORKDIR /app/api
EXPOSE 3000
CMD ["node", "--import", "tsx", "src/server.ts"]

FROM runtime AS worker
COPY workers/tsconfig.json workers/
COPY workers/src workers/src
WORKDIR /app/workers
CMD ["node", "--import", "tsx", "src/index.ts"]

# Run once per release, before the new API and worker start.
FROM build AS migrate
USER node
WORKDIR /app/api
CMD ["npx", "prisma", "migrate", "deploy"]

FROM build AS web-build
# Compiled into the JavaScript, so it is public and fixed at build time.
ARG VITE_API_URL
RUN test -n "$VITE_API_URL" && npm run build:frontend

FROM nginxinc/nginx-unprivileged:stable-alpine AS web
ARG VITE_API_URL
# The page may only talk to this address (Content-Security-Policy).
ENV API_ORIGIN=$VITE_API_URL
COPY frontend/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=web-build /app/frontend/dist /usr/share/nginx/html
EXPOSE 8080

# Last, so it is what a build without --target produces.
FROM ${SERVICE} AS selected
