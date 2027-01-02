# GoodPlay as it runs on a server. One image is both the site and its upkeep: GOODPLAY_PART says which (cli/container.ts).
# docs/going-online.md has the steps. Nothing in here is secret: .dockerignore says what comes in.

FROM node:24-bookworm-slim AS build
WORKDIR /goodplay
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
# What leads from the packed scripts back to the source is of no use to a visitor or the server.
RUN npm run build && rm -rf builds/*/sourcemaps && find builds -name "*.map" -delete

FROM node:24-bookworm-slim AS packages
WORKDIR /goodplay
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:24-bookworm-slim
# What stays when the container goes lies in /kept. Whoever is in front of the site says in this header who asks.
ENV NODE_ENV=production HOST=0.0.0.0 GOODPLAY_PROXY_HEADER=X-Forwarded-For \
  GOODPLAY_STEAM_CALLS=/kept/steam-calls GOODPLAY_SHARE=/kept/shared GOODPLAY_SHARED_FILES=/kept/files GOODPLAY_PICTURES=/kept/pictures GOODPLAY_PLANET=/kept/planet GOODPLAY_BACKUPS=/kept/backups \
  GOODPLAY_LAST_CONTAINER=/kept/last-container
WORKDIR /goodplay
COPY --from=packages /goodplay/node_modules ./node_modules
COPY package.json ./
COPY app ./app
COPY core ./core
COPY cli ./cli
COPY --from=build /goodplay/builds ./builds
# A new volume begins with these rights, so that nobody has to be root to write to it.
RUN install -d -o node -g node -m 700 /kept
USER node
# The first ten minutes are for a backup and a migration. After that, four seconds of silence end the visits.
HEALTHCHECK --start-period=10m --start-interval=1s --interval=2s --timeout=5s --retries=2 CMD ["test", "-f", "/tmp/well"]
CMD ["node", "cli/container.ts"]
