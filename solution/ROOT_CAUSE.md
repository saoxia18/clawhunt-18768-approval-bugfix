# Root Cause Analysis and Fix Design

## 1. Symptom summary

Under concurrent approvals, the workbench exhibits three interacting failures:

1. Lost updates: two concurrent `POST /api/approvals/:id/decide` requests with the same `expected_version: 1` both return HTTP 200, `version` increments twice in last-write-wins fashion, and the second write overwrites the winner's status.
2. Optimistic state gets stuck after 409: in a two-tab UI session, the losing request's `409` handler rolls back to a stale snapshot captured before the request started — potentially overwriting a newer server state — leaving the card badge out of sync with the database.
3. Out-of-order WebSocket regression: an older `approval.updated` frame (e.g. `version: 3`, `pending`) arriving after a newer one (`version: 4`, `approved`) overwrites the store and card badge back to `pending`.

## 2. Root causes in starter code

### Root cause A — check-then-act race across an async boundary (backend)

`ApprovalService.decide` in the starter performs:

1. `findById(id)` and compare `current.version !== expectedVersion`.
2. `await sleep(DECISION_LATENCY_MS)` — an asynchronous I/O gap (simulating real DB/network latency).
3. `updateUnconditional(id, status)` — `UPDATE approvals SET status = ?, version = version + 1 WHERE id = ?` with no version predicate, then persist.

Because step 1 and step 3 are separated by `await`, two requests both read `version == 1`, both pass the JS-level check, then both execute an unconditional update. Optimistic locking cannot live only in an in-memory `if` check; the version predicate must be enforced atomically by the storage write (or serialized transaction boundary).

### Root cause B — non-monotonic WebSocket reducer (frontend store)

`web/src/store/approvalsStore.ts` `applyWsRaw` calls `replaceItem(incoming)` unconditionally, without comparing `incoming.version` to the locally held item's `version`. WebSocket frames and HTTP responses can arrive out of order; last-arrival-wins conflates network arrival order with causal version order.

### Root cause C — stale snapshot rollback and blind HTTP page replacement (frontend store)

- `decide` snapshots `current` before the optimistic update. On `409`, it calls `replaceItem(snapshot)`, ignoring `body.approval` returned by the server and discarding any newer updates that arrived via WS while the request was in flight.
- `loadPage` replaces `state.items` wholesale from the HTTP list response. If a `loadPage` request started before a newer WS update and resolves after it, it can also regress `version`/`status`.
- `applyWsRaw` also drops messages when a merge is done carelessly — so fix merges `{...existing, ...incoming}` only when incoming version is not older, and ignores strictly older versions.

## 3. Reference solution (`solution/fix.patch`)

- **Backend repository**: `updateIfVersion(id, expectedVersion, status)` runs a single SQL statement:
  `UPDATE approvals SET status = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?`
  It checks `db.getRowsModified() === 1` and synchronously persists the exported SQLite bytes to disk (`store.persist()`) **before** reading back and returning. Because Node.js executes this JS statement sequence in one synchronous turn (no `await` between the SQL `UPDATE`, row-count check, and file write), the compare-and-swap is atomic with respect to concurrent requests handled by this process.
- **Backend service**: keeps input validation (`decision` in approve/approved/reject/rejected; positive integer `expected_version`), 404 existence check, and the configurable latency delay (`await sleep(...)`, default 80ms) to demonstrate that correctness comes from atomic CAS rather than removing the race window. On CAS miss it re-reads the latest row and throws `HttpError(409, 'version conflict', { current_version: latest.version, approval: latest, entity: latest })`. The controller serializes `{ error, message, current_version, approval, entity }` at HTTP 409. Successful commits invoke `onUpdated` -> WS broadcast carrying the new monotonic `version`.
- **Frontend store**:
  - `upsertIfNotOlder(incoming)` drops any entity with `incoming.version < existing.version` and otherwise merges fields (`{...existing, ...incoming}`), used for both WS events and HTTP responses.
  - `loadPage` merges each fetched item against current local state so a newer local `version` is never regressed by a slow list response.
  - On `409`, the store applies the authoritative latest entity from the 409 response (`approval`/`entity`/`item`) or falls back to `GET /api/approvals/:id` if missing — never reverting to a stale snapshot. On network/other errors it attempts a fresh `fetchApproval` reconciliation. Optimistic status retains the current `version` number so any committed server event (version + 1) is strictly newer and accepted.
  - Reconnect logic (`connect()` exponential-less fixed 1s backoff timer + `loadPage()` on `onopen`) is preserved.

## 4. Second correct implementation (`solution/alt_fix.patch`, deliberately different architecture)

- Backend repository uses a **promise-chain write mutex** (`enqueue`) plus explicit `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK` SQL transactions (`applyDecisionInTransaction`). Inside the transaction it re-reads the row under `BEGIN IMMEDIATE`, compares `lockedRow.version` to `expectedVersion`, rolls back on mismatch (returning a discriminated union `DecisionOutcome` rather than throwing from repository), and commits the write on match. Service maps outcomes to HTTP 404/409/200. This proves the verifier accepts a different SQL/state strategy (transactional serialization rather than `WHERE version` CAS).
- Frontend store uses `Map<number, Approval>` (`itemsById`) + `highWaterVersion: Map<number, number>` monotonic watermarks + explicit ordered `order: number[]` array and reducer-style `reduceEntity`/`emit` rebuilds instead of object-array replacement.

Both architectures pass all 13 verifier tests unchanged; all five mutants fail.

## 5. Known scope boundaries (documented honestly)

- `sql.js` is an in-process SQLite engine persisted to a file after writes; multi-process deployments against a shared network DB would use a server-backed SQLite/PostgreSQL engine (the SQL CAS `WHERE version = ?` pattern remains identical). For the single-server benchmark contract this is fully durable and atomic.
- `DECISION_LATENCY_MS` (default 80ms) intentionally slows `decide` only; list pagination has zero artificial delay and meets p95 < 200ms at 1000 rows with large margin.
