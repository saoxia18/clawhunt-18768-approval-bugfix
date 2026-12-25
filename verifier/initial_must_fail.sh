#!/usr/bin/env bash
# Runs the verifier against an unmodified workspace (or TARGET_WORKSPACE).
# Expected on the buggy starter: exits NON-ZERO and failing output contains
# the test id `stale_ws_event_overwrites_newer_state`.
set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
TARGET="${TARGET_WORKSPACE:-$ROOT_DIR/workspace}"
OUT_DIR="${EVIDENCE_DIR:-$ROOT_DIR/evidence}"
mkdir -p "$OUT_DIR"
LOG_FILE="$OUT_DIR/initial_must_fail.log"

cd "$ROOT_DIR"
set +e
TARGET_WORKSPACE="$TARGET" EVIDENCE_DIR="$OUT_DIR" \
  npx vitest run verifier/ws_ordering.test.ts verifier/api_concurrency.test.ts \
  --reporter=default 2>&1 | tee "$LOG_FILE"
EXIT_CODE=${PIPESTATUS[0]}
set -e

echo "INITIAL_RUN_VITEST_EXIT_CODE=$EXIT_CODE"
if [ "$EXIT_CODE" -ne 0 ] && grep -q "stale_ws_event_overwrites_newer_state" "$LOG_FILE"; then
  echo "INITIAL_DEFECT_CONFIRMED: initial implementation fails with stale_ws_event_overwrites_newer_state"
else
  echo "INITIAL_DEFECT_NOT_CONFIRMED: exit=$EXIT_CODE or missing stale_ws_event_overwrites_newer_state failure"
fi

exit "$EXIT_CODE"
