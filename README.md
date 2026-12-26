# Multi-User Approval Workbench — Benchmark Task Package (Bugfix Track)

Complete React + Node hard-difficulty bugfix benchmark package: initial buggy workspace, reference solution patch, a second structurally different correct implementation patch, an independent black-box verifier, real recorded debugging trajectory, mutant verification matrix, and reproducible evidence.

## 1. Package contents

| Path | Purpose |
|---|---|
| `TASK.md` | Buyer/model task statement: symptoms, repro commands, exact HTTP/WS/UI/SQLite contract, performance threshold |
| `workspace/` | Initial buggy project (Express + `sql.js` + `ws` backend, React 18 + Vite + TS frontend, `controllers/services/repositories/ws/routes` and `store/api/components` layering, `package-lock.json`) |
| `solution/fix.patch` | Reference solution unified diff (`patch -p1` from inside `workspace/`) |
| `solution/alt_fix.patch` | Second correct implementation unified diff (mutex + `BEGIN IMMEDIATE` transactions; Map/watermark frontend store) |
| `solution/ROOT_CAUSE.md` | Root-cause analysis and design rationale |
| `verifier/` | Independent verifier (`*.test.ts`, helpers, fixtures, `globalSetup.ts`, `initial_must_fail.sh`, `MANIFEST.sha256`) |
| `trajectory/steps.jsonl` | Real recorded commands with timestamps, real exit codes, durations and raw output excerpts |
| `scripts/verify_all.sh` | One-command end-to-end check: structure + SHA256 manifest + starter must-fail + REF full verifier -> `OVERALL: PASS` |
| `scripts/run_matrix.py` | Runs `REF`, `ALT` and 5 evasion/incomplete mutants `M0`–`M4` in isolated package copies via `verify_all.sh` |
| `scripts/check_manifest.mjs` | Verifies SHA256 hashes and exact file set of `verifier/` |
| `scripts/record_trajectory.py` | Regenerates `trajectory/steps.jsonl` by executing the real repro -> read -> patch -> re-verify sequence |
| `Dockerfile`, `docker-compose.test.yml` | Containerized reproducible environment (Node 20 LTS + Debian Chromium + python3); runs `verify_all.sh` and full matrix inside container |
| `REVIEW.md` | Independent review checklist, sign-off conclusion, and bidirectional requirement ↔ test ID traceability matrix |
| `LICENSE_SOURCES.md` | Original authorship, synthetic data declaration, AI training/rewriting grant, full dependency SPDX license table |
| `evidence/` | Raw run logs, JUnit XML, matrix results, performance JSON, UI screenshots, Docker CI logs |

## 2. Quick start (native, macOS / Linux)

Requirements: Node >= 20.11 (tested on Node 22.23.2 and Docker `node:20-bookworm-slim`), npm, `patch`, `python3`, and a Chromium/Chrome binary for Playwright UI tests (uses `CHROME_PATH` if set, then Playwright cache paths, then `/usr/bin/chromium`, `/usr/bin/google-chrome`, `/opt/google/chrome/google-chrome`). No browser download is triggered by `npm ci` because tests use `playwright-core`.

```bash
# 1) Install locked dependencies (root for verifier, workspace for app)
npm ci --include=dev
(cd workspace && npm ci --include=dev)

# 2) Seed & run the app manually (optional — verifier starts isolated instances by itself)
cd workspace
npm run db:seed          # creates ./data/approvals.sqlite (200 rows by default)
npm run dev              # serves API + WS (/ws) + Vite React UI together at http://localhost:3000
# production mode:
npm run build && npm start
cd ..

# 3) Verify the initial workspace is defective (EXPECTED: exit code non-zero, failure includes stale_ws_event_overwrites_newer_state)
bash verifier/initial_must_fail.sh

# 4) Run the full verifier directly (self-starts isolated server instances on free ports).
# Default target is workspace/ (the mutable working copy under test, e.g. after applying fix.patch
# or after a solver edits it in place). Running on unpatched starter is EXPECTED to fail.
(cd workspace && patch -p1 < ../solution/fix.patch)   # optional: apply reference fix to workspace/ in place
npx vitest run verifier --reporter=junit              # exit code 0 on reference fix; JUnit XML on stdout
# Or write JUnit XML to a file while printing readable output:
npx vitest run verifier --reporter=default --reporter=junit --outputFile.junit=evidence/verifier.junit.xml
# To test an external fixed workspace without modifying workspace/, pass TARGET_WORKSPACE=<dir>.

# 5) One-command reference-solution verification (expected final line: OVERALL: PASS, exit 0)
bash scripts/verify_all.sh

# 6) Run full mutant / alternative-implementation matrix (writes evidence/matrix/*)
python3 scripts/run_matrix.py
```

### Docker (fully closed-loop inside container)

```bash
docker compose -f docker-compose.test.yml up --build --exit-code-from verifier
```

The container builds from `node:20-bookworm-slim`, installs `chromium` (`CHROME_PATH=/usr/bin/chromium`), runs `npm ci` from both lockfiles, and executes both `scripts/verify_all.sh` and `python3 scripts/run_matrix.py` inside the container. Only the initial `docker build` needs network access to pull the base image and npm packages.

## 3. Environment variables

| Variable | Where | Meaning |
|---|---|---|
| `DB_PATH` | workspace server / `db:seed` | SQLite database file path (default `workspace/data/approvals.sqlite` relative to cwd) |
| `PORT` | workspace server / `dev` | Listen port (default `3000` for `npm start`/`npm run dev`; verifier uses ephemeral `PORT=0` per isolated instance) |
| `SEED_COUNT` | workspace server / `db:seed` | Number of synthetic rows seeded into an empty DB (default `200`; perf test uses `1000`) |
| `DECISION_LATENCY_MS` | workspace service | Artificial async I/O latency inside `decide` before write/commit (default `80` ms, kept in REF to prove CAS works under latency) |
| `CHROME_PATH` | verifier | Explicit Chromium executable path override |
| `TARGET_WORKSPACE` | verifier / `verify_all.sh` | Run verifier against a specific workspace implementation directory |
| `SOLUTION_PATCH` | `verify_all.sh` | Patch applied to a clean `workspace/` copy when `TARGET_WORKSPACE` is unset (default `solution/fix.patch`; matrix passes mutant patches) |
| `EVIDENCE_DIR` | verifier / scripts | Directory for JUnit XML, `perf_1000.json`, screenshots, and logs (defaults to `evidence/`) |

## 4. Persistence and reproducibility notes

- SQLite engine: `sql.js@1.13.0` (SQLite 3 compiled to WebAssembly, MIT license). Chosen over `better-sqlite3` so `npm ci` works on any OS/architecture without native compilation or GitHub binary downloads. Every accepted write calls `db.export()` synchronously and writes the genuine SQLite 3 file to `DB_PATH`. Verifier reads that file independently with `sql.js` and checks header `SQLite format 3\0` plus row `version` and `status`.
- Verifier isolation: every test file runs in its own Vitest forked process and launches a **fresh child-process server** (`node server/dist/index.js`) in a temporary workspace copy with its own DB file and OS-assigned free port, then kills the process and deletes the temp directory. Verifier code never imports reference-solution business modules (`services`, `repositories`, `store` internals); assertions go through public HTTP, DOM text, store snapshot via `window.__approvalsStore.getState()`, WebSocket frames, and reading the on-disk SQLite file.
- Concurrency determinism: tests assert across multiple row IDs (`1`, `42`, `77` storm of 10, `8` live-WS UI conflict, `2` second-card WS ordering) so solutions special-casing `id=1` are rejected.
