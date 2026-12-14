#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

[[ -f ../web/public/data/metadata.json ]] || (cd ../web && bun ../scripts/generate-static-data/index.ts)

port=${CASES_PORT:-8130}
ready=$(mktemp)
trap 'rm -f "$ready"' EXIT
CASES_PORT=$port CASES_OWNER=$$ CASES_READY=$ready bun cases/server.ts &
for _ in $(seq 100); do
  [[ -s $ready ]] && break
  sleep 0.1
done
[[ -s $ready ]] || { echo "cases: the fixture server did not start on port $port" >&2; exit 1; }

export NODE_PATH=$PWD/node_modules
export EXPECTED_APP_VERSION=$(<../version.txt)
export EXPO_PUBLIC_API_URL=http://127.0.0.1:$port
export EXPO_PUBLIC_STATIC_DATA_BASE_URL=http://127.0.0.1:$port/data
if [[ -z ${LYNKEUS_TOKEN:-} ]]; then
  if [[ -f .lynkeus/token ]]; then
    LYNKEUS_TOKEN=$(<.lynkeus/token)
  else
    LYNKEUS_TOKEN=$(openssl rand -hex 24)
  fi
fi
export LYNKEUS_TOKEN

bunx lynkeus case run --host-command "LYNKEUS_PORT={port} bunx lynkeus headless start" "$@"
