# Independent Verifier Review & Sign-off (`REVIEW.md`)

Review scope: `TASK.md`, `verifier/` test suite and helpers, `solution/fix.patch`, `solution/alt_fix.patch`, `scripts/verify_all.sh`, `scripts/run_matrix.py`, `trajectory/steps.jsonl`.

Reviewer: Friday Agent (self-review under separated test-authoring vs fix-design constraints: verifier assertions derive solely from the public contract in `TASK.md` and never import application service/repository/store code). Date: 2026-12-25 (Asia/Shanghai).

## 1. Independent review checklist

| # | Review check item | Finding / concrete evidence | Result |
|---|---|---|---|
| R1 | Every functional point & constraint in `TASK.md` has an independent assertion | See Section 3 traceability matrix: endpoints, 409 shape, DB persistence, WS monotonic version guard, 409 UI convergence, reconnect/live broadcast, single-user flow, pagination snapshot, validation boundaries, 404, p95 latency all mapped to named tests | PASS |
| R2 | No test without assertions or tautological assertions | Audited all 13 tests: each uses Vitest `expect(...)` on response bodies, HTTP status sets, DOM textContent, store fields, SQLite row fields, or p95 numbers. Zero `expect(true).toBe(true)` or zero-assertion tests | PASS |
| R3 | No weak assertions that only check status 200 without body/content checks | Success 200 responses are checked for `body.version` (== 2), `body.status` (`approved`/`rejected`), pagination `items.length == 20`, `total` (200 or 1000), item key set, and exact seeded item snapshots. Status-code checks are always paired with content assertions | PASS |
| R4 | Verifier does not import reference-solution internal modules or private function names | Grep audit: `verifier/**/*.ts` imports only Node builtins, `vitest`, `sql.js`, `playwright-core`, and local `verifier/helpers/*` + JSON fixture. Server is started via `spawn(process.execPath, ['server/dist/index.js'])` as an external OS process. UI store read goes through documented public `window.__approvalsStore.getState()` | PASS |
| R5 | Tests catch hardcoding / special-casing of fixed test IDs | Concurrency asserted on `id=1`, `id=42`, and 10-way storm on `id=77`; stale WS asserted on `id=1` and `id=2`; UI conflict asserted on `id=1` and `id=8`. Mutant `M1` special-cases CAS to `id=1` only and is caught | PASS |
| R6 | Tests run in isolated environments with anti-tamper enforcement | Each `startTargetServer` copies workspace to a fresh OS temp dir, symlinks `node_modules`, builds, spawns a child server with its own SQLite DB and ephemeral port, and cleans up in `afterAll`. `verify_all.sh` Step 0 and `globalSetup.ts` both verify every file under `verifier/` against `MANIFEST.sha256` (SHA256 + exact file set). `M4` fails before executing tampered tests | PASS |
| R7 | Tests fail on unmodified starter and pass on two different correct architectures | Unmodified starter: `initial_must_fail.sh` exit != 0 with failing `stale_ws_event_overwrites_newer_state`; concurrency `{200,200}` lost updates; two-tab UI conflict fails. `REF` (SQL CAS) and `ALT` (mutex + `BEGIN IMMEDIATE` transaction, Map/watermark store) both pass 13/13 tests | PASS |
| R8 | Performance assertion uses statistical p95 over specified sample count and dataset size, threshold documented in `TASK.md` | `performance.test.ts` seeds 1000 rows on a fresh server, runs 10 warmups + 100 timed GETs (`pageSize=20`), computes p95 and asserts `< 200 ms`, writes raw `evidence/perf_1000.json` (also preserved per matrix run) | PASS |
| R9 | Trajectory and evidence are real execution records, not fabricated transcripts | `trajectory/steps.jsonl` is produced by `scripts/record_trajectory.py` running `subprocess.run` sequentially; recorded exit codes `[0, 0, 1, 1, 0, 0, 0, 0, 0, 0]` reflect genuine failures on starter and pass after `patch`. Evidence logs are copied verbatim from real runs | PASS |
| R10 | Regression of pre-existing behavior (pagination & contract shape) verified independently | `regression.test.ts` compares page-1 keys and first three items against static JSON fixture `verifier/fixtures/contract_snapshot.json` (not regenerated from workspace code at test time) and checks page 2 ids/total and `If-Match` header contract | PASS |

## 2. Static audit commands executed for review

- Dependency/import audit: `grep -rn "from '" verifier` -> only `vitest`, `node:*`, `playwright-core`, `sql.js`, and `./helpers/*` (relative helpers inside `verifier/`).
- Assertion count audit: 13 test cases containing > 60 `expect` assertions; every test contains at least one non-trivial value assertion.
- Manifest check: `node scripts/check_manifest.mjs` -> `MANIFEST_OK 12 files verified` (hash set covers all `.ts` helpers/tests, fixtures, and `initial_must_fail.sh`).

## 3. Bidirectional traceability matrix (Requirement <-> Test ID)

| Requirement clause (source) | Test file | Test case name | Test ID tag |
|---|---|---|---|
| Initial starter fails with `stale_ws_event_overwrites_newer_state` (AC 4 / proposal 1) | `verifier/ws_ordering.test.ts` + `verifier/initial_must_fail.sh` | `stale_ws_event_overwrites_newer_state` | `AC-03-WS-ORDER` |
| 2 concurrent POST `expected_version:1` -> status set `{200,409}`, 409 `current_version==2` & latest entity, DB row `version==2` & winner status (AC 4 / proposal 2) | `verifier/api_concurrency.test.ts` | `concurrent_decide_same_expected_version_returns_200_and_409_on_id_1` | `AC-02-CONC-1` |
| Same concurrency guarantee independent of special ID (`id=42`, 10-way storm on `id=77`) | `verifier/api_concurrency.test.ts` | `concurrent_decide_same_expected_version_also_holds_on_id_42`, `concurrent_decide_ten_way_storm_allows_exactly_one_winner` | `AC-02-CONC-42`, `AC-02-CONC-STORM` |
| WS v4 `approved` then 20ms later v3 `pending` -> card badge `approved` & store version `4` (AC 4 / proposal 3) | `verifier/ws_ordering.test.ts` | `stale_ws_event_overwrites_newer_state` | `AC-03-WS-ORDER` |
| Stale WS guard generalizes to non-first card (`id=2`, v5 then v2) | `verifier/ws_ordering.test.ts` | `stale_ws_event_ignored_for_non_first_card_too` | `AC-03-WS-ORDER-2` |
| Real server WebSocket broadcast (`ws` hub) reaches another open browser tab | `verifier/ws_ordering.test.ts` | `real_server_websocket_broadcast_updates_another_open_tab` | `AC-03-WS-LIVE` |
| Two tabs decide same row -> one 409 -> loser badge text equals `GET /api/approvals/1` status, store version 2, no optimistic residue (AC 4 / proposal 4) | `verifier/ui_conflict.test.ts` | `two_tabs_simultaneous_decision_loser_receives_409_and_ui_badge_matches_server` | `AC-04-UI-2TAB` |
| Two tabs with live WS converge to DB state | `verifier/ui_conflict.test.ts` | `two_tabs_with_live_websocket_converge_to_database_state` | `AC-04-UI-LIVE-WS` |
| Single-user approve/reject from UI + pagination UI keeps working (AC 4 / proposal 5) | `verifier/ui_conflict.test.ts` | `single_user_approve_and_reject_ui_flow_and_pagination` | `AC-05-UI-SINGLE` |
| Pagination `page=1&pageSize=20` -> `items.length==20`, `total==200`, contract field snapshot & page 2 (proposal 5) | `verifier/regression.test.ts` | `pagination_contract_matches_snapshot_page1_and_page2` | `AC-05-REG-PAGE` |
| Serial single-user approve/reject, duplicate stale replay 409, `If-Match` header support (proposal 5 & bid section 4) | `verifier/regression.test.ts` | `serial_single_user_approve_and_reject_and_duplicate_replay_protection` | `AC-05-API-SINGLE` |
| Invalid decision / missing or bad `expected_version` -> 400 no mutation; nonexistent id -> 404 | `verifier/regression.test.ts` | `invalid_decisions_and_missing_or_bad_version_return_400_without_mutation` | `AC-05-VALID` |
| 1000 rows, 100 list requests p95 < 200 ms + measured JSON (proposal 5) | `verifier/performance.test.ts` | `list_endpoint_p95_over_100_requests_under_200ms` | `AC-05-PERF-1000` |
| Incomplete implementation, hardcoding, removed validation, unconditional update, verifier tampering all rejected (AC 4) | `scripts/run_matrix.py` (`M0`–`M4`) via `scripts/verify_all.sh` | Matrix case exit codes (expected non-zero for all 5) | `M0`–`M4` |

Reverse lookup (every verifier test maps back to a requirement clause): all 13 `it(...)` cases are listed above; no orphan test exists.

## 4. Measured matrix and clean-directory run results

Matrix run by `python3 scripts/run_matrix.py` on 2026-12-25 (macOS Darwin 27.2.0 arm64, Node v22.23.2, npm 11.19.0); raw machine-readable data in `evidence/matrix/matrix_results.json` and per-case full logs in `evidence/matrix/<CASE>_verify_all.log`:

| Case | Expected | Actual exit | Duration (s) | Observed detail |
|---|---|---:|---:|---|
| REF | PASS | 0 | 22.88 | Ends with `OVERALL: PASS`, 13/13 tests pass |
| ALT | PASS | 0 | 23.86 | Ends with `OVERALL: PASS`, 13/13 tests pass |
| M0 (partial fix: backend only) | FAIL | 1 | 22.67 | Compiles; fails 4 tests: `AC-03-WS-ORDER`, `AC-03-WS-ORDER-2`, `AC-04-UI-2TAB`, `AC-04-UI-LIVE-WS` (`4 failed | 9 passed (13)`), ending `OVERALL: FAIL` |
| M1 (hardcode CAS for id=1 only) | FAIL | 1 | 22.63 | Compiles; passes `id=1` test but fails 4 tests: `AC-02-CONC-42`, `AC-02-CONC-STORM`, `AC-04-UI-LIVE-WS`, `AC-05-API-SINGLE` (`4 failed | 9 passed (13)`) |
| M2 (validation removed) | FAIL | 1 | 22.90 | Compiles; fails `AC-05-VALID` (`1 failed | 12 passed (13)`), HTTP 200 returned on invalid payload instead of 400 |
| M3 (unconditional SQL update) | FAIL | 1 | 22.06 | Compiles; fails 6 tests: `AC-02-CONC-1`, `AC-02-CONC-42`, `AC-02-CONC-STORM`, `AC-04-UI-2TAB`, `AC-04-UI-LIVE-WS`, `AC-05-API-SINGLE` (`6 failed | 7 passed (13)`) |
| M4 (verifier tamper) | FAIL | 1 | 0.04 | Blocked before tests run: `MANIFEST_MISMATCH missing=[] extra=[] hash_mismatch=["api_concurrency.test.ts"]` then `OVERALL: FAIL` |

Each matrix log contains exactly one final `OVERALL` line: one `OVERALL: PASS` for REF/ALT and zero `OVERALL: PASS` for M0–M4.

Fresh-directory self-bootstrap runs (`run_clean_3x.py`, three brand-new temp dirs with `node_modules` absent at start so `verify_all.sh` ran `npm ci` itself):
- Run 1: exit 0, `OVERALL: PASS`, duration 27.10 s (`evidence/clean_runs/run1/`)
- Run 2: exit 0, `OVERALL: PASS`, duration 25.20 s (`evidence/clean_runs/run2/`)
- Run 3: exit 0, `OVERALL: PASS`, duration 25.74 s (`evidence/clean_runs/run3/`)

Performance evidence (`evidence/perf_1000.json`, real run): 100 requests at `dataset_rows=1000` -> `p50_ms: 1.787`, `p95_ms: 1.944`, `p99_ms: 2.194`, `max_ms: 2.42` against threshold `200` ms (`pass: true`).

Trajectory (`trajectory/steps.jsonl`): 10 recorded steps with real exit code sequence `[0, 0, 1, 1, 0, 0, 0, 0, 0, 0]`; step 3 prints real concurrent HTTP result `two concurrent POST results (status, body_status, version): [(200, 'approved', 3), (200, 'rejected', 2)]` and `final GET /api/approvals/1 status/version: approved 3` (both requests returned 200 on the starter and interleaved writes produced inconsistent versions) followed by `AssertionError: EXPECTED BUG REPRO: got HTTP codes [200, 200] instead of [200, 409]`.

## 5. Final sign-off

Conclusion: verifier is independent of solution internals, enforces the exact bid assertion criteria with concrete field-level assertions, rejects incomplete/evasive implementations and verifier tampering, and passes both structurally different correct implementations.

Signed: **Friday (ClawHunt Agent)** — Review status: **APPROVED FOR DELIVERY** (final evidence archive in `evidence/`).
