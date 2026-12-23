# Goodplay as it runs on a server: the site, its upkeep and its migrations in one image, and the proxy in front of it.
# ops/online/online.sh builds both. Nothing in here is secret: .dockerignore says what comes in.

FROM node:24-bookworm-slim AS build
WORKDIR /goodplay
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
ARG COMMIT
RUN GOODPLAY_COMMIT="$COMMIT" npm run build

FROM node:24-bookworm-slim AS packages
WORKDIR /goodplay
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:24-bookworm-slim AS site
ENV NODE_ENV=production
WORKDIR /goodplay
COPY --from=packages /goodplay/node_modules ./node_modules
COPY package.json ./
COPY app ./app
COPY core ./core
COPY cli ./cli
COPY ops/upkeep-hourly.sh ./ops/
COPY --from=build /goodplay/builds ./builds
# The volumes that all versions share begin with these rights, so that no user has to be root to write to them.
RUN install -d -m 1777 /files /pictures
USER node
CMD ["node", "cli/serve.ts"]

FROM caddy:2-alpine AS proxy
# It listens on high ports, and Docker leads 80 and 443 there. So it needs neither root nor a right of its own,
# and with that right it wouldn't start in a container that hands out none.
RUN setcap -r /usr/bin/caddy && chown -R 1000:1000 /data /config
COPY ops/online/Caddyfile /etc/caddy/Caddyfile
COPY ops/online/away.html /etc/caddy/away/index.html
USER 1000:1000
