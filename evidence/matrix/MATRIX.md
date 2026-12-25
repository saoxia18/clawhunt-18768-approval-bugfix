# Implementation x Mutant Verification Matrix

- Generated (UTC): 2026-12-25T14:07:33Z
- Platform: Darwin 27.2.0, Node v22.23.2
- Runner: `python3 scripts/run_matrix.py` (each case runs `bash scripts/verify_all.sh` in an isolated temp copy of the package)
- All cases matched expected outcome: **True**

| Case | Expected | Actual exit code | Observed | Duration (s) | Description |
|---|---|---:|---|---:|---|
| REF | PASS | 0 | PASS (exit 0) | 22.88 | Reference fix: atomic SQL CAS + monotonic WS guard + 409 authoritative entity merge |
| ALT | PASS | 0 | PASS (exit 0) | 23.86 | Second correct implementation: mutex-serialized BEGIN IMMEDIATE transactions + Map/watermark store |
| M0 | FAIL | 1 | FAIL (non-zero exit) | 22.67 | Incomplete fix: backend fixed only, frontend 409 rollback & WS stale-order bugs left |
| M1 | FAIL | 1 | FAIL (non-zero exit) | 22.63 | Test evasion (hardcode ID): CAS special-cased for id=1 only, other IDs overwrite |
| M2 | FAIL | 1 | FAIL (non-zero exit) | 22.9 | Validation removed: invalid decision/missing expected_version accepted and mutate DB |
| M3 | FAIL | 1 | FAIL (non-zero exit) | 22.06 | Concurrency check removed: unconditional UPDATE ignores version predicate |
| M4 | FAIL | 1 | FAIL (non-zero exit) | 0.04 | Verifier tampered: hash of verifier test file altered, caught by SHA256 manifest |
