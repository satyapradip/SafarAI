FROM node:24.22.1-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

FROM base AS workspace
WORKDIR /workspace
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY packages/config/package.json packages/config/
COPY packages/types/package.json packages/types/
RUN pnpm --filter @safarai/backend... install --frozen-lockfile
COPY backend/ backend/
COPY packages/ packages/
COPY --chmod=755 infra/staging/*.sh /usr/local/lib/safarai/
COPY infra/staging/runtime-grants.sql /usr/local/lib/safarai/

FROM workspace AS migrate
ENV HOME=/tmp
WORKDIR /workspace/backend
USER node
ENTRYPOINT ["/usr/local/lib/safarai/migrate.sh"]

FROM workspace AS build
RUN pnpm --filter @safarai/types build \
    && pnpm --filter @safarai/backend db:generate \
    && pnpm --filter @safarai/backend build \
    && pnpm --filter @safarai/backend --prod deploy --legacy /release
COPY infra/staging/copy-prisma-client.cjs /tmp/copy-prisma-client.cjs
RUN node /tmp/copy-prisma-client.cjs /workspace/backend /release \
    && cd /release \
    && node -e "new (require('@prisma/client').PrismaClient)(); require('@safarai/types'); require('argon2')"

FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=5000
COPY --from=build /release/node_modules ./node_modules
COPY --from=build /release/dist ./dist
COPY --from=build /release/package.json ./
COPY --chmod=755 infra/staging/api.sh infra/staging/read-secret.sh /usr/local/lib/safarai/
COPY infra/staging/provider-secret.cjs infra/staging/hosted-origin.sh /usr/local/lib/safarai/
USER node
EXPOSE 5000
ENTRYPOINT ["/usr/local/lib/safarai/api.sh"]
CMD ["node", "dist/index.js"]
