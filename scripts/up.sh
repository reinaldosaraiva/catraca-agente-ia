#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
docker compose -p catraca up -d --build --wait
