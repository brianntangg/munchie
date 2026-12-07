# syntax=docker/dockerfile:1
# Munchie web: build the Expo web export, then serve it with a small Node server (server/).
# The final image holds only Node, the static export and the server: no npm, compilers, tests or source maps.

# ---- Stage 1: install dependencies and export the web app ----
FROM node:24-alpine AS build
WORKDIR /app/apps/mobile
# Install from the lock file first, so this layer is cached until dependencies change.
COPY apps/mobile/package.json apps/mobile/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY apps/mobile/ ./
# No EXPO_PUBLIC_ settings are baked in: the server injects them at runtime, so one image runs
# against staging or production ("build once, deploy many").
RUN rm -f .env .env.local \
 && npx expo export --platform web --output-dir dist \
 && find dist -name '*.map' -delete

# ---- Stage 2: runtime ----
FROM node:24-alpine AS runtime
# npm and corepack are not needed to run the server; removing them shrinks the image and its attack surface.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn*
ENV NODE_ENV=production \
    PORT=8080 \
    WEB_ROOT=/srv/web
WORKDIR /srv
COPY --from=build --chown=root:root /app/apps/mobile/dist /srv/web
COPY --chown=root:root server/server.mjs server/lib.mjs server/package.json /srv/server/
# Version and commit are stamped by CI and reported by /health.
ARG APP_VERSION=dev
ARG GIT_SHA=unknown
ENV APP_VERSION=$APP_VERSION \
    GIT_SHA=$GIT_SHA
LABEL org.opencontainers.image.source="https://github.com/brianntangg/munchie" \
      org.opencontainers.image.description="Munchie web app" \
      org.opencontainers.image.version=$APP_VERSION \
      org.opencontainers.image.revision=$GIT_SHA
# Files are owned by root and read-only to the app user; the process runs as the unprivileged "node" user.
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/health || exit 1
CMD ["node", "/srv/server/server.mjs"]
