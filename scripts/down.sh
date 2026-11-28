#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
# Preserva o volume pgdata (sem -v).
docker compose -p catraca down --remove-orphans
