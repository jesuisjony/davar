#!/usr/bin/env bash
set -euo pipefail

usage() {
  printf 'Usage: %s <label> <glob> [<glob> ...]\n' "$0" >&2
  exit 2
}

[[ $# -ge 2 && -n $1 ]] || usage
label=$1
shift
paths=()
for pattern in "$@"; do
  [[ -n $pattern ]] || usage
  case $pattern in
    *'*'* | *'?'* | *'['*) paths+=(":(top,glob)$pattern") ;;
    *) paths+=(":(top,glob)\\$pattern") ;;
  esac
done

labels=${PR_LABELS:-}
while IFS= read -r name; do
  if [[ $name == "$label" ]]; then
    exit 0
  fi
done <<< "${labels//,/$'\n'}"

matches=$(git diff --no-renames --name-only "${BASE_REF:-origin/main}...HEAD" -- "${paths[@]}")
if [[ -n $matches ]]; then
  printf 'These files require the PR label "%s":\n%s\n' "$label" "$matches" >&2
  exit 1
fi
