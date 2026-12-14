#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
root=$PWD

if ! scripts/check-paths-guard.sh native-build \
  mobile/app.json mobile/eas.json mobile/package.json bun.lock \
  'mobile/ios/**' 'mobile/android/**'; then
  echo "These changes can't ship over the air. Add the native-build label only if a store build is planned." >&2
  exit 1
fi

venv=$(git rev-parse --git-path verify-venv)
[[ -x $venv/bin/python ]] || python3 -m venv "$venv"
venv=$(cd "$venv" && pwd)
"$venv/bin/python" -m pip install -q -r .github/ci/requirements.txt
export PATH="$venv/bin:$PATH"

pg_bin=$(dirname "$(command -v initdb 2>/dev/null || ls -d /usr/lib/postgresql/*/bin/initdb | sort -V | tail -n 1)")
pg_data=$(mktemp -d)
pg_port=54329
"$pg_bin/initdb" -D "$pg_data" -U postgres -A trust >/dev/null
"$pg_bin/pg_ctl" -D "$pg_data" -l "$pg_data/log" -o "-p $pg_port -k $pg_data -c listen_addresses=127.0.0.1" -w start >/dev/null
trap '"$pg_bin/pg_ctl" -D "$pg_data" -m fast -w stop >/dev/null; rm -rf "$pg_data"' EXIT
"$pg_bin/createdb" -h 127.0.0.1 -p "$pg_port" -U postgres davar_server_test

(
  cd api
  export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:$pg_port/davar_server_test
  export TEST_DATABASE_URL=$DATABASE_URL
  export PGHOST=127.0.0.1
  bun install --frozen-lockfile
  bun run db:migrate
  bun test
  PYTHONPATH=lib/bore python -m pytest tests/bore -q
)

(cd web && bun install --frozen-lockfile && bun run lint && bun x tsc --noEmit && bun run build && bun test)

(cd mobile && bun install --frozen-lockfile && bun run lint && bun run test)

(
  cd mobile
  base=${LYNKEUS_BASE:-origin/main}
  bunx lynkeus map build >/dev/null
  bunx lynkeus map check --base "$base"
  if git diff --quiet "$base"...HEAD -- cases lynkeus.config.json scripts/cases.sh patches package.json bun.lock; then
    cases=$(bunx lynkeus case impact --files --base "$base")
  else
    cases=$(ls cases/*.md)
  fi
  if [[ -n $cases ]]; then
    bash scripts/cases.sh $cases
  else
    echo "lynkeus: no mobile case reached by this diff"
  fi
)

cd "$root"
PYTHONPATH=. python -m pytest -q tests/test_hutter_morphology.py tests/test_hutter_attested_morphology.py
python -m pytest -q tools/bani/tests
python -m pytest -q tests/test_translit_benchmark.py tests/test_dss_transformation.py
python -m pytest -q tests/test_besorah_remediation.py tests/test_merge_strongs.py tests/test_delitzsch_review.py
python -m pytest -q tests/test_instance_policy.py tests/test_instance_counts.py
PYTHONPATH=. python -m pytest -q tests/test_greek_*.py tests/test_definition_hygiene.py
python -m pytest -q tests/test_hutter_transcription.py
python -m pytest -q tests/test_relationship_candidates.py
python -m pytest -q tests/test_knowledge_*.py tests/test_commentary_corpus.py
bun test tests/fixtures/knowledge/legacy-mapping.test.ts
bash scripts/ci/dup-code.sh
