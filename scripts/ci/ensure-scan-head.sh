#!/bin/sh
set -eu

if ! git cat-file -e "$1^{commit}" 2>/dev/null; then
  git fetch --no-tags origin "$1"
fi
git rev-parse --verify "$1^" >/dev/null
