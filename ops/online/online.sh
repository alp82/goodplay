#!/usr/bin/env bash
# Puts Goodplay online on this server and keeps it there. docs/going-online.md has the steps.
set -euo pipefail

usage='Use:
  ops/online/online.sh up                 Puts this version online: builds it, makes a backup, migrates, changes over, and looks whether it works
  ops/online/online.sh back               Puts the version before it online again
  ops/online/online.sh status             What runs, whether the catalog is well, and how much room is left
  ops/online/online.sh logs [part]        What was said, for example by "site". Ctrl+C ends it
  ops/online/online.sh backup             Makes a backup now. One is made every day, too
  ops/online/online.sh load <file>        Fills an empty catalog with a copy of another one, made with pg_dump
  ops/online/online.sh restore <folder>   Puts the newest backups of a folder into the catalog
  ops/online/online.sh down               Stops everything and keeps all data'

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
# Everything that belongs to this server and to nobody else: settings, secrets, backups. Git ignores the folder.
export GOODPLAY_HOME=${GOODPLAY_ONLINE:-$root/online}
versions=$GOODPLAY_HOME/versions
LEAST_ROOM_GB=8

say() { printf '\n%s\n' "$*"; }
fail() { printf '\n%s\n' "$*" >&2; exit 1; }
compose() { docker compose --file "$here/compose.yaml" --project-directory "$here" "$@"; }

read_settings() {
  command -v docker >/dev/null || fail 'Docker is missing. docs/going-online.md says how to get it.'
  local version; version=$(docker version --format '{{.Server.Version}}' 2>/dev/null) || fail 'Docker does not answer. Does it run, and may you use it?'
  [ "${version%%.*}" -ge 27 ] || fail "Docker $version is too old. Goodplay needs 27 or newer."
  if [ ! -f "$GOODPLAY_HOME/settings" ]; then
    mkdir -p "$GOODPLAY_HOME" && cp "$here/settings.example" "$GOODPLAY_HOME/settings"
    fail "Fill in $GOODPLAY_HOME/settings first, and then start this again."
  fi
  local name value
  # Read and not run, so that a space or a bracket in it does no harm.
  while IFS='=' read -r name value; do
    case $name in GOODPLAY_* | MAIL_FROM) export "$name=$value" ;; esac
  done < "$GOODPLAY_HOME/settings"
  [ -n "${GOODPLAY_HOST:-}" ] || fail "GOODPLAY_HOST is empty in $GOODPLAY_HOME/settings. It is the name that people type."
  export GOODPLAY_PROJECT=${GOODPLAY_PROJECT:-goodplay-online}
  local port=${GOODPLAY_HTTPS_PORT:-443}
  GOODPLAY_URL=https://$GOODPLAY_HOST
  [ "$port" = 443 ] || GOODPLAY_URL=$GOODPLAY_URL:$port
  export GOODPLAY_URL
  export GOODPLAY_BACKUPS=${GOODPLAY_BACKUPS:-$GOODPLAY_HOME/backups}
  # What the site writes belongs to whoever runs this, but never to root.
  local user group; user=$(id -u) group=$(id -g)
  [ "$user" != 0 ] || user=1000 group=1000
  export GOODPLAY_USER=$user:$group
}

# Makes what can be made up, and leaves what is there. The folder is closed to everybody else on this computer.
# The files in it are open, because in its container each part is another user.
make_secrets() {
  local all=$GOODPLAY_HOME/secrets
  mkdir -p "$all"/{db,site,upkeep} "$GOODPLAY_BACKUPS"
  chmod 700 "$GOODPLAY_HOME" "$all"
  if [ ! -s "$all/db/postgres_password" ]; then random > "$all/db/postgres_password"; fi
  if [ ! -s "$all/site/goodplay_secret" ]; then random > "$all/site/goodplay_secret"; fi
  chmod 755 "$all"/*/ && chmod 644 "$all"/*/*
  if [ "$(id -u)" = 0 ]; then chown "$GOODPLAY_USER" "$GOODPLAY_BACKUPS"; fi
}
random() { head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

# Makes the logins of roles.sql, and gives the site and upkeep one each. What is right already stays, so "up" does it every time.
# A password stands only in the address that its part reads. Whoever deletes that file gets a new one with the next "up".
make_roles() {
  local all=$GOODPLAY_HOME/secrets owner site
  owner=$(password_in "$all/upkeep/database_url" goodplay_owner) site=$(password_in "$all/site/database_url" goodplay_site)
  { printf '\\set %s %s\n' owner_password "$owner" site_password "$site"; cat "$here/roles.sql"; } | compose exec -T db psql --no-psqlrc --username goodplay --dbname postgres || return 1
  printf 'postgres://goodplay_owner:%s@db:5432/goodplay\n' "$owner" > "$all/upkeep/database_url"
  printf 'postgres://goodplay_site:%s@db:5432/goodplay\n' "$site" > "$all/site/database_url"
  chmod 644 "$all"/{upkeep,site}/database_url
}
# The one that is there, or a new one when it isn't one of ours.
password_in() { sed -nE "s|^postgres://$2:([0-9a-f]{64})@db:5432/goodplay\$|\1|p" "$1" 2>/dev/null | grep . || random; }

has_room() {
  local place free
  for place in "$(docker info --format '{{.DockerRootDir}}')" "$GOODPLAY_HOME"; do
    [ -d "$place" ] || continue
    free=$(($(df -Pk "$place" | awk 'NR == 2 { print $4 }') / 1048576))
    [ "$free" -ge "$LEAST_ROOM_GB" ] || fail "Only $free GB are free for $place, and a new version needs up to $LEAST_ROOM_GB. Nothing was changed."
  done
}

current() { tail -n 1 "$versions" 2>/dev/null || true; }
before() { tail -n 2 "$versions" 2>/dev/null | head -n -1; }

# Always with the version that runs, because only that one is sure to know the tables as they are.
backup() { GOODPLAY_VERSION=$(current) compose run --rm --no-deps upkeep node cli/upkeep.ts backup; }

# Starts the site and what stands around it in the version that GOODPLAY_VERSION names.
change_over() {
  docker tag "$GOODPLAY_PROJECT-proxy:$GOODPLAY_VERSION" "$GOODPLAY_PROJECT-proxy:now"
  compose up --detach --no-deps --wait --wait-timeout 120 site || return 1
  compose up --detach --no-deps --wait --wait-timeout 60 proxy upkeep || return 1
}

# As a visitor sees it, through the proxy and with its certificate. The first certificate takes a moment.
works() {
  local port=${GOODPLAY_HTTPS_PORT:-443} trust=() try
  # On such a name the proxy makes a certificate of its own, for trying all of this on one's own computer.
  [[ $GOODPLAY_HOST != *.localhost ]] || trust=(--insecure)
  for try in $(seq 30); do
    if curl --silent --fail --output /dev/null --max-time 10 "${trust[@]}" --resolve "$GOODPLAY_HOST:$port:127.0.0.1" "$GOODPLAY_URL/about"; then return 0; fi
    sleep 3
  done
  return 1
}

up() {
  make_secrets
  has_room
  local commit old version; commit=$(git -C "$root" rev-parse --short HEAD 2>/dev/null || echo unknown)
  old=$(current)
  version=$(date -u +%Y%m%d-%H%M%S)-$commit
  say "Building $version ..."
  local part
  for part in site proxy; do docker build --quiet --pull --target "$part" --build-arg "COMMIT=$commit" --tag "$GOODPLAY_PROJECT-$part:$version" "$root" >/dev/null || fail 'The build failed. Nothing was changed.'; done
  export GOODPLAY_VERSION=$version
  # Mended versions of what we only use come along, too.
  compose pull --quiet db || fail "Docker can't fetch the database. Nothing was changed."
  compose up --detach --wait --wait-timeout 180 db || fail "The database doesn't start. See: ops/online/online.sh logs db"

  # Upkeep ends at its next safe point, so that it neither holds up the migration nor works on half of it.
  if [ -n "$old" ]; then compose stop upkeep; fi
  make_roles || { resume "$old"; fail "The database doesn't know its logins, so nothing was migrated. Above stands why."; }
  if [ -n "$old" ]; then
    say 'Making a backup ...'
    backup || { resume "$old"; fail 'There is no backup, so nothing was migrated. The version before goes on.'; }
  fi
  # The old site goes on meanwhile. A page that needs a table which is being changed says "Try again".
  say 'Bringing the database up to date ...'
  compose run --rm --no-deps upkeep node cli/migrate.ts || { resume "$old"; fail 'The migration failed and changed nothing. The version before goes on.'; }

  say 'Changing over ...'
  if ! change_over; then
    compose logs --tail 20 site >&2 || true
    if [ -n "$old" ]; then
      resume "$old"
      forget_old
      fail "$version doesn't start. $old is online again."
    fi
    fail "$version doesn't start. Above stands what it said."
  fi
  printf '%s\n' "$version" >> "$versions"
  forget_old
  works || fail "The site runs, but nobody reaches $GOODPLAY_URL. Does the name lead here, and are the ports 80 and 443 open? See: ops/online/online.sh logs proxy"
  say "$version is online: $GOODPLAY_URL"
}

resume() { if [ -n "$1" ]; then GOODPLAY_VERSION=$1 change_over; fi; }

back() {
  local now to; now=$(current) to=$(before)
  [ -n "$to" ] || fail 'There is no version before this one.'
  docker image inspect "$GOODPLAY_PROJECT-site:$to" >/dev/null 2>&1 || fail "$to isn't on this computer any more."
  export GOODPLAY_VERSION=$to
  if ! change_over; then resume "$now"; fail "$to doesn't start. $now goes on."; fi
  # So that "back" doesn't lead to where one just came from.
  sed -i '$d' "$versions"
  say "$to is online again. The database stays as it is."
}

# Only into an empty catalog, because it throws away what is there.
load() {
  [ -f "${1:-}" ] || fail "$usage"
  make_roles || fail "The database doesn't know its logins, so nothing was changed."
  [ "$(compose exec -T db psql --username goodplay_owner --dbname goodplay -Atc 'select count(*) from (select from games limit 1) as any_game')" = 0 ] || fail 'There are games in this catalog already, so nothing was changed.'
  compose stop site upkeep
  say 'Copying the catalog. The site is away for some minutes ...'
  # From an empty database, because the copy can be older and knows nothing of newer tables that hang on its own.
  compose exec -T db psql --username goodplay --dbname postgres --quiet -c 'drop database goodplay with (force)' -c 'create database goodplay'
  # The new one belongs to nobody yet.
  make_roles || fail "The database doesn't know its logins. Begin again with: ops/online/online.sh up"
  local ok=yes
  # As the owner and never as the superuser, because a copy can hold commands, and with those rights they could start programs.
  compose exec -T db pg_restore --username goodplay_owner --dbname goodplay --no-owner --no-privileges --single-transaction < "$1" || ok=no
  compose exec -T db vacuumdb --username goodplay_owner --dbname goodplay --schema public --analyze --quiet
  # The copy can be from an older version.
  compose run --rm --no-deps upkeep node cli/migrate.ts
  change_over
  [ "$ok" = yes ] || fail 'The copy could not be read, so the catalog is still empty.'
  say 'The catalog is here.'
}

# The one that runs and the one to go back to.
forget_old() {
  local keep part tag
  keep=$(tail -n 2 "$versions"; echo now)
  for part in site proxy; do
    for tag in $(docker image ls --format '{{.Tag}}' "$GOODPLAY_PROJECT-$part"); do
      grep -qxF "$tag" <<< "$keep" || docker image rm "$GOODPLAY_PROJECT-$part:$tag" >/dev/null || true
    done
  done
}

status() {
  compose ps --format 'table {{.Service}}\t{{.Status}}'
  say "Version $(current), before it $(before)"
  compose exec upkeep node cli/upkeep.ts status || true
  echo
  compose exec site node cli/accounts.ts status || true
  echo
  df -h "$(docker info --format '{{.DockerRootDir}}')" "$GOODPLAY_BACKUPS" 2>/dev/null || df -h "$GOODPLAY_BACKUPS"
}

action=${1:-}
case $action in up | back | status | logs | backup | load | restore | down) ;; *) echo "$usage"; exit 2 ;; esac
read_settings
GOODPLAY_VERSION=$(current)
export GOODPLAY_VERSION
[ "$action" = up ] || [ -n "$GOODPLAY_VERSION" ] || fail 'Nothing is online yet. Begin with: ops/online/online.sh up'
case $action in
  up | back | status | backup) "$action" ;;
  load) load "${2:-}" ;;
  logs) compose logs --follow --tail 100 "${@:2}" ;;
  restore)
    [ -d "${2:-}" ] || fail "$usage"
    from=$(cd "$2" && pwd)
    # Upkeep keeps the backups of each database in a folder of its own.
    [ ! -d "$from/goodplay" ] || from=$from/goodplay
    compose run --rm --no-deps --volume "$from:/restore:ro" upkeep node cli/upkeep.ts restore /restore ;;
  down) compose down ;;
esac
