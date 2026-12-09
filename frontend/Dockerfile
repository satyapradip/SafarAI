FROM node:24.22.1-bookworm-slim AS build
WORKDIR /workspace
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
COPY packages/config/package.json packages/config/
COPY packages/types/package.json packages/types/
RUN pnpm --filter @safarai/frontend... install --frozen-lockfile
COPY frontend/ frontend/
COPY packages/ packages/
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_WS_URL
ARG NEXT_PUBLIC_OLA_MAPS_API_KEY
ENV NEXT_TELEMETRY_DISABLED=1
RUN test -n "$NEXT_PUBLIC_API_URL" && pnpm --filter @safarai/types build \
    && SAFARAI_NEXT_STANDALONE=1 pnpm --filter @safarai/frontend build \
    && test -f frontend/.next/standalone/frontend/server.js

FROM node:24.22.1-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /workspace/frontend/.next/standalone/ ./
COPY --from=build /workspace/frontend/.next/static/ ./frontend/.next/static/
COPY --from=build /workspace/frontend/public/ ./frontend/public/
USER node
EXPOSE 3000
CMD ["node", "frontend/server.js"]
