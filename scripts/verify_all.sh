#!/usr/bin/env bash
# End-to-end verification entrypoint.
# Step 0: structure + verifier SHA256 manifest anti-tamper check
# Step 1: assert unmodified initial workspace fails with stale_ws_event_overwrites_newer_state
# Step 2: apply reference solution patch to an isolated copy of workspace/
# Step 3: run full verifier suite (HTTP / SQLite file / WS / Playwright UI / perf) and emit OVERALL: PASS
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
EVIDENCE_DIR="${EVIDENCE_DIR:-$ROOT_DIR/evidence}"
mkdir -p "$EVIDENCE_DIR"

TMP_BASE=""
cleanup() {
  if [ -n "$TMP_BASE" ] && [ -d "$TMP_BASE" ]; then
    rm -rf "$TMP_BASE"
  fi
}
trap cleanup EXIT

fail() {
  echo "ERROR: $*" >&2
  echo "OVERALL: FAIL"
  exit 1
}

echo "=== Step 0: Deliverable structure and verifier integrity ==="
REQUIRED=(
  TASK.md
  workspace/package.json
  workspace/package-lock.json
  solution/fix.patch
  verifier/MANIFEST.sha256
  trajectory/steps.jsonl
  scripts/verify_all.sh
  scripts/run_matrix.py
  scripts/check_manifest.mjs
  Dockerfile
  docker-compose.test.yml
  README.md
  REVIEW.md
  LICENSE_SOURCES.md
)
for rel in "${REQUIRED[@]}"; do
  [ -f "$rel" ] || fail "missing required file: $rel"
done
[ -d evidence ] || fail "missing evidence/ directory"
echo "Structure check OK (${#REQUIRED[@]} required files + evidence/)"

node scripts/check_manifest.mjs || fail "verifier manifest integrity check failed"

command -v patch >/dev/null 2>&1 || fail "patch command is required"
command -v node >/dev/null 2>&1 || fail "node is required"

if [ ! -x "$ROOT_DIR/node_modules/.bin/vitest" ]; then
  echo "Installing root verifier dependencies via npm ci..."
  NODE_ENV=development npm ci --include=dev --no-audit --no-fund || fail "root npm ci failed"
fi
if [ ! -x "$ROOT_DIR/workspace/node_modules/.bin/tsc" ]; then
  echo "Installing workspace dependencies via npm ci..."
  (cd workspace && NODE_ENV=development npm ci --include=dev --no-audit --no-fund) || fail "workspace npm ci failed"
fi

echo "Node version: $(node --version), npm version: $(npm --version), platform: $(uname -srm)"

if [ "${SKIP_INITIAL_CHECK:-0}" != "1" ]; then
  echo "=== Step 1: Verify unmodified starter fails (expected non-zero) ==="
  if TARGET_WORKSPACE="$ROOT_DIR/workspace" EVIDENCE_DIR="$EVIDENCE_DIR" bash verifier/initial_must_fail.sh > "$EVIDENCE_DIR/initial_check_console.log" 2>&1; then
    INIT_CODE=0
  else
    INIT_CODE=$?
  fi
  cat "$EVIDENCE_DIR/initial_check_console.log"
  if [ "$INIT_CODE" -eq 0 ]; then
    fail "initial workspace unexpectedly passed (exit 0)"
  fi
  grep -q "stale_ws_event_overwrites_newer_state" "$EVIDENCE_DIR/initial_must_fail.log" || fail "missing stale_ws_event_overwrites_newer_state failure in initial run"
  echo "Initial defect check confirmed (exit=$INIT_CODE, contains stale_ws_event_overwrites_newer_state)"
fi

echo "=== Step 2: Prepare isolated implementation workspace ==="
TMP_BASE="$(mktemp -d "${TMPDIR:-/tmp}/verify-all-XXXXXX")"
SOL_WS="$TMP_BASE/workspace"
mkdir -p "$SOL_WS"
(cd "$ROOT_DIR/workspace" && tar cf - --exclude=node_modules --exclude=dist --exclude=data --exclude=server/dist --exclude=server/.dev --exclude=server/.seed --exclude=.git .) | (cd "$SOL_WS" && tar xf -) || fail "failed to copy workspace to isolated directory"
ln -s "$ROOT_DIR/workspace/node_modules" "$SOL_WS/node_modules"

if [ -n "${TARGET_WORKSPACE:-}" ]; then
  SOL_WS="$(cd "$TARGET_WORKSPACE" && pwd)"
  echo "Using provided TARGET_WORKSPACE=$SOL_WS"
else
  PATCH_TO_APPLY="${SOLUTION_PATCH:-solution/fix.patch}"
  [ -f "$ROOT_DIR/$PATCH_TO_APPLY" ] || fail "solution patch missing: $PATCH_TO_APPLY"
  (cd "$SOL_WS" && patch -p1 < "$ROOT_DIR/$PATCH_TO_APPLY") || fail "patch failed to apply: $PATCH_TO_APPLY"
  echo "Applied $PATCH_TO_APPLY to isolated workspace copy"
fi

echo "=== Step 3: Run full independent verifier suite ==="
if TARGET_WORKSPACE="$SOL_WS" EVIDENCE_DIR="$EVIDENCE_DIR" \
  npx vitest run verifier --reporter=default --reporter=junit --outputFile.junit="$EVIDENCE_DIR/verifier.junit.xml" \
  > "$EVIDENCE_DIR/verify_all_vitest.log" 2>&1; then
  TEST_CODE=0
else
  TEST_CODE=$?
fi
cat "$EVIDENCE_DIR/verify_all_vitest.log"
[ "$TEST_CODE" -eq 0 ] || fail "verifier suite failed with exit code $TEST_CODE"

echo "OVERALL: PASS"
