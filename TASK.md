# Task: Multi-User Approval Workbench — Optimistic Concurrency & WebSocket Ordering Bugfix

## 1. Business background

A multi-user approval workbench serves concurrent approvers. Operators review purchase requests in a paginated table/card view, submit `approve` or `reject` decisions, and receive real-time status updates pushed over WebSocket (`/ws`).

## 2. Observable symptoms (bugs to fix)

1. **Concurrent decisions overwrite each other (lost update).** When two tabs submit different decisions for the same approval with the same `expected_version`, both requests can return HTTP 200 and the last writer silently overwrites the winner's status in SQLite.
2. **409 conflict leaves stale optimistic state on screen.** In a two-tab session, the losing tab applies an optimistic status before the request finishes. When it receives HTTP 409, its rollback restores a stale snapshot captured before the request — undoing a newer status that already arrived via WebSocket — so the card badge disagrees with the server and with `GET /api/approvals/:id`.
3. **Out-of-order WebSocket events overwrite newer state.** The WebSocket handler applies incoming `approval.updated` payloads unconditionally. If an older event (`version: 3`, `status: pending`) arrives after a newer one (`version: 4`, `status: approved`), the card badge and store regress to `pending` / `version: 3`.

## 3. Environment and reproduction

Stack: Node >= 20.11 LTS, TypeScript, Express 4, SQLite (`sql.js` 1.13.0 WASM build of SQLite 3, persisted as a standard SQLite 3 database file), `ws` 8, React 18 + Vite 5. Testing: Vitest 2 + Playwright (`playwright-core` 1.57, Chromium).

```bash
# From package root: install locked dependencies
npm ci --include=dev
cd workspace
npm ci --include=dev
npm run db:seed                 # writes ./data/approvals.sqlite with 200 deterministic rows (default)
npm run dev                     # starts API + WebSocket + Web UI together on http://localhost:3000
```

Run the defect check against the unmodified starter:

```bash
bash verifier/initial_must_fail.sh
# Expected on unmodified starter: exits NON-ZERO; log contains failed case stale_ws_event_overwrites_newer_state
```

Run the full verifier (self-starting isolated server instances per test file; no manual dev server needed). By default it tests `workspace/` — i.e. the working copy after the solver's edits (or `TARGET_WORKSPACE` if set). Applying the reference fix to `workspace/` first makes this command exit 0:

```bash
# Typical evaluation flow after solver edits workspace/ in place:
npx vitest run verifier --reporter=junit   # exit code 0 on a correct fix; non-zero on buggy/incomplete fixes

# Or run explicitly against a separately patched workspace without touching workspace/:
TARGET_WORKSPACE=/path/to/fixed-workspace npx vitest run verifier --reporter=junit --outputFile.junit=evidence/verifier.junit.xml
```

To run end-to-end verification of the reference solution automatically (verifies starter must-fail first, then applies `solution/fix.patch` to a temp copy and runs the full suite) without touching `workspace/`:

```bash
bash scripts/verify_all.sh
# Expected final line: OVERALL: PASS (exit code 0)
```

Optional external server mode: set `TARGET_WORKSPACE=/path/to/workspace` so the verifier builds and launches that workspace in isolated temporary directories. Chromium discovery uses `CHROME_PATH` if set, then Playwright browser caches, then system Chromium paths.

## 4. Required public HTTP / WS / persistence contract (MUST be preserved)

### Data model

An approval object has keys: `id` (int), `title` (string), `requester` (string), `amount` (number), `status` (`"pending" | "approved" | "rejected"`), `version` (int, starts at 1, increments by exactly 1 per accepted decision), `updated_at` (ISO-8601 string).

### Endpoints

- `GET /api/health` -> 200 `{ "ok": true }`
- `GET /api/approvals?page=<int>&pageSize=<int>` -> 200 `{ items: Approval[], total: number, page: number, pageSize: number }`.
  - Default seed (`SEED_COUNT=200`): `total == 200`, page 1 with `pageSize=20` returns exactly 20 items ordered by `id` ascending, ids 1..20. `page=2` returns ids 21..40.
  - With `SEED_COUNT=1000` on a fresh DB: `total == 1000`. Average/p95 latency requirement below.
- `GET /api/approvals/:id` -> 200 with the latest `Approval`; 404 if id does not exist.
- `POST /api/approvals/:id/decide`:
  - Body: `{ "decision": "approve" | "reject", "expected_version": <positive int> }`. `"approved"`/`"rejected"` are accepted aliases. Alternatively `expected_version` may be supplied via the `If-Match` header (e.g. `If-Match: 1`).
  - **Success (200):** returns updated `Approval` JSON with `status` equal to `"approved"` (for approve) or `"rejected"` (for reject), and `version == expected_version + 1`. Broadcasts a WebSocket message of the form `{ "type": "approval.updated", "approval": { ...updatedApproval }, "version": <newVersion> }`.
  - **Version conflict (409):** when the stored version differs from `expected_version`, return HTTP 409 with JSON containing `current_version` (exact current integer version, e.g. `2`) and the latest entity in `approval` (also accepted `entity`/`item`, reference solution provides `approval`) with the latest `status` and `version`. MUST NOT mutate the row on conflict.
  - **Validation errors (400):** invalid `decision` (anything outside approve/approved/reject/rejected, e.g. `"maybe"`, `123`), missing `expected_version` (and no `If-Match`), or non-positive/non-integer `expected_version` MUST return HTTP 400 and MUST NOT mutate row or version.
  - **Not found (404):** nonexistent id on decide or get returns 404.
  - **Atomicity:** N concurrent requests with the same `expected_version` produce exactly one 200 and N-1 409s; SQLite row `version` becomes `expected_version + 1` and stored `status` equals the single 200 winner's `status`.
  - **Database file:** SQLite database lives at `DB_PATH` (default `workspace/data/approvals.sqlite`, configurable via env `DB_PATH`). The on-disk file MUST be a real SQLite 3 file (header `SQLite format 3\0`) whose row matches API state at response time.

### Frontend / WebSocket contract

- Web UI served by `npm start` (production build) or `npm run dev` shows cards for current page items and exposes:
  - card element: `[data-testid="approval-card-<id>"]`
  - status badge: `[data-testid="status-badge"]` inside card, exact text `pending` / `approved` / `rejected`
  - buttons: `[data-testid="approve-btn"]` and `[data-testid="reject-btn"]`
  - read-only debug store handle `window.__approvalsStore.getState()` returning `{ items, page, pageSize, total, connected }` where each item has `id`, `status`, `version`.
- **Monotonic WS updates:** ignore any incoming `approval.updated` event whose `version` is strictly less than the version already held in the store for that approval id.
- **409 rollback reconciliation:** on 409 the client MUST discard optimistic local changes and converge to the authoritative latest server entity (from the 409 response body and/or a fresh `GET /api/approvals/:id`), never reverting over a newer state. Badge text and `window.__approvalsStore.getState()` `status`/`version` must match `GET /api/approvals/:id`.
- **Reconnect:** WS client reconnects automatically on disconnect and refetches the current page via HTTP on reconnect so missed updates are reconciled.
- **Single-user behavior:** serial approve/reject continues to work from the UI and API, and pagination (`Prev`/`Next`, page info text) keeps working.

## 5. Allowed modification scope

Fixes may modify backend service/repository/controller/route/ws layers and frontend store/api/components inside `workspace/`. Do NOT change the public HTTP route paths, field names or status codes above, do NOT remove pagination, and do NOT add test-only backdoors (e.g. no `/api/test/*` reset endpoints, no special-casing test IDs).

## 6. Performance requirement

With `SEED_COUNT=1000` rows seeded in SQLite, 100 sequential requests to `GET /api/approvals?page=<1..50>&pageSize=20` must achieve **p95 latency < 200 ms** (`verifier/performance.test.ts` writes measured JSON to `evidence/perf_1000.json`).

## 7. Acceptance verifier mapping

| Assertion criterion | Test file / script | Test ID |
|---|---|---|
| Starter fails with `stale_ws_event_overwrites_newer_state` | `verifier/initial_must_fail.sh` | `stale_ws_event_overwrites_newer_state` |
| 2 concurrent requests -> `{200, 409}`, 409 `current_version == 2` + entity, DB `version == 2` & winner status | `verifier/api_concurrency.test.ts` | `AC-02-CONC-1`, `AC-02-CONC-42`, `AC-02-CONC-STORM` |
| WS v4 `approved` then v3 `pending` -> badge `approved` and store version `4` | `verifier/ws_ordering.test.ts` | `AC-03-WS-ORDER`, `AC-03-WS-ORDER-2` |
| Live WS broadcast propagation | `verifier/ws_ordering.test.ts` | `AC-03-WS-LIVE` |
| Two tabs decide same row -> loser badge equals `GET /api/approvals/:id` status, no stale optimism | `verifier/ui_conflict.test.ts` | `AC-04-UI-2TAB` |
| Single-user approve/reject, pagination & contract snapshot | `verifier/ui_conflict.test.ts`, `verifier/regression.test.ts` | `AC-05-UI-SINGLE`, `AC-05-REG-PAGE`, `AC-05-API-SINGLE` |
| Validation & 404 boundaries do not mutate DB | `verifier/regression.test.ts` | `AC-05-VALID` |
| 1000 rows, 100 requests p95 < 200ms | `verifier/performance.test.ts` | `AC-05-PERF-1000` |
