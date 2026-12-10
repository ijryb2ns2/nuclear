#!/usr/bin/env bash
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT/packages/player"

for attempt in 1 2; do
  log="$ROOT/ios-build-$attempt.log"
  set +e
  pnpm exec tauri ios build --ci --target aarch64 --no-sign --verbose \
    --config '{"build":{"beforeBuildCommand":""}}' 2>&1 | tee "$log"
  status=${PIPESTATUS[0]}
  set -e

  if [ "$status" -eq 0 ]; then
    exit 0
  fi

  if [ "$attempt" -eq 1 ] && grep -Eiq \
    'Could not resolve host|Connection reset by peer|failed to download|Timeout was reached|HTTP (502|503|504)' "$log"; then
    echo '::warning::Transient download failure; retrying once with existing build cache.'
    continue
  fi

  echo "::error::iOS build failed (exit $status). See ios-build-diagnostics artifact."
  python3 - "$log" <<'PY'
import pathlib
import re
import sys

lines = pathlib.Path(sys.argv[1]).read_text(errors='replace').splitlines()
errors = [line for line in lines if re.search(r'error(?:\[E\d+\])?:|fatal error:', line, re.I)]
for line in errors[-20:]:
    escaped = line.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
    print(f'::error title=iOS compiler::{escaped}')
PY
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    {
      printf '### iOS build failed\n\nExit code: %s. Full output is in the diagnostics artifact.\n\n```text\n' "$status"
      tail -n 60 "$log"
      printf '\n```\n'
    } >> "$GITHUB_STEP_SUMMARY"
  fi
  exit "$status"
done
