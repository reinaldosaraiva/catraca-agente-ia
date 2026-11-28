#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
COMPOSE_FILE_GATES=gates/docker-compose.gates.yml
trap 'docker compose -p catraca-gates -f "$COMPOSE_FILE_GATES" down -v --remove-orphans' EXIT
docker compose -p catraca-gates -f "$COMPOSE_FILE_GATES" up --build --abort-on-container-exit --exit-code-from test
