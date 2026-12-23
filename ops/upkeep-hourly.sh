#!/bin/sh
# Runs upkeep every hour, for a container, which has no timer. When the container
# is told to stop, so is upkeep, and it ends at a safe point.

child=
trap 'kill "$child" 2>/dev/null; wait "$child"; exit 0' TERM INT

while true; do
  node cli/upkeep.ts &
  child=$!
  wait "$child"
  sleep 3600 &
  child=$!
  wait "$child"
done
