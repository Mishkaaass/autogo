FROM node:22.23.5-trixie-slim@sha256:68c76cfad89921b927eae28ba21407475e29d0ce450afcdbe70c1532db042b64 AS build
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY src ./src
COPY test ./test
RUN npm test && npm prune --omit=dev --no-audit --no-fund
# Only the Node executable and application dependencies cross into runtime.
FROM debian:trixie-slim@sha256:a72b4433de1cf7d6bae0c4cee74d0547f58601a643b3375f070c51600d63b6b2
RUN apt-get update && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends ca-certificates libstdc++6 libatomic1 \
    && groupadd --gid 1000 node && useradd --uid 1000 --gid 1000 --create-home node \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /usr/local/bin/node /usr/local/bin/node
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node test/smoke.mjs ./smoke.mjs
COPY --chown=node:node test/live-smoke.mjs ./live-smoke.mjs
COPY --chown=node:node test/marketplace-smoke.mjs ./marketplace-smoke.mjs
COPY --chown=node:node test/scheduling-smoke.mjs ./scheduling-smoke.mjs
COPY --chown=node:node test/platform-smoke.mjs ./platform-smoke.mjs
COPY --chown=node:node test/journey-smoke.mjs ./journey-smoke.mjs
COPY --chown=node:node test/service-ops-smoke.mjs ./service-ops-smoke.mjs
COPY --chown=node:node test/security-lab.mjs ./security-lab.mjs
RUN node --version && ! command -v npm && ! command -v yarn \
    && node -e "require('pg');require('sharp');require('@nestjs/core')"
USER node
EXPOSE 3000
CMD ["node","dist/main.js"]
