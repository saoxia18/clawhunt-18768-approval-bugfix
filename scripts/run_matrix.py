#!/usr/bin/env python3
"""Run the reference/ALT implementations and 5 defective evasion mutants in isolated package copies.

Every case runs `bash scripts/verify_all.sh` (which performs structure + SHA256 manifest checks and runs
the black-box verifier against an isolated implementation workspace). Writes:
  evidence/matrix/matrix_results.json
  evidence/matrix/MATRIX.md
  evidence/matrix/<CASE>_verify_all.log
  evidence/matrix/<CASE>.junit.xml (when the suite reached Vitest)
"""
import difflib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "evidence" / "matrix"


def diff_dirs(base: Path, mod: Path) -> str:
    out = []
    for p in sorted(mod.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(mod)
        if str(rel).startswith(("node_modules", "dist", "data")) or "server/dist" in str(rel):
            continue
        old_p = base / rel
        old = old_p.read_text().splitlines(keepends=True) if old_p.exists() else []
        new = p.read_text().splitlines(keepends=True)
        if old != new:
            out.extend(difflib.unified_diff(old, new, fromfile=f"a/{rel}", tofile=f"b/{rel}", n=3))
    return "".join(out)


def filter_patch_paths(patch_text: str, prefix: str) -> str:
    blocks = []
    cur = []
    for line in patch_text.splitlines(keepends=True):
        if line.startswith("--- "):
            if cur:
                blocks.append("".join(cur))
            cur = [line]
        else:
            cur.append(line)
    if cur:
        blocks.append("".join(cur))
    kept = [b for b in blocks if f"a/{prefix}" in b.splitlines()[0] or f"a/{prefix}" in b.splitlines()[1]]
    return "".join(kept)


def replace_once(text: str, old: str, new: str) -> str:
    count = text.count(old)
    if count != 1:
        raise RuntimeError(f"Anchor expected exactly once, found {count}: {old[:80]!r}")
    return text.replace(old, new, 1)


def build_mutant_workspace(case: str, tmp: Path) -> Path:
    """Return a patched workspace copy representing `case`."""
    ws = tmp / "mutant_ws"
    shutil.copytree(ROOT / "workspace", ws, ignore=shutil.ignore_patterns("node_modules", "dist", "data", ".git", ".dev", ".seed"))

    ref_patch = (ROOT / "solution" / "fix.patch").read_text()
    alt_patch = (ROOT / "solution" / "alt_fix.patch").read_text()

    if case == "REF":
        subprocess.run(["patch", "-p1"], input=ref_patch, text=True, cwd=ws, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        return ws
    if case == "ALT":
        subprocess.run(["patch", "-p1"], input=alt_patch, text=True, cwd=ws, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        return ws

    # M0..M3 start from the reference fix and break one specific invariant cleanly (must compile).
    subprocess.run(["patch", "-p1"], input=ref_patch, text=True, cwd=ws, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)

    if case == "M0":
        # Incomplete fix: restore starter frontend store (backend fixed, UI 409 rollback + WS order bugs remain).
        shutil.copy2(ROOT / "workspace" / "web" / "src" / "store" / "approvalsStore.ts", ws / "web" / "src" / "store" / "approvalsStore.ts")
    elif case == "M1":
        # Gaming tests via fixed-ID special-casing: CAS for id == 1, unconditional write for all other IDs.
        repo_p = ws / "server" / "src" / "repositories" / "approvalRepository.ts"
        t = repo_p.read_text()
        t = replace_once(
            t,
            """    this.store.db.run(
      'UPDATE approvals SET status = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?',
      [status, ts, id, expectedVersion],
    );""",
            """    if (id === 1) {
      this.store.db.run(
        'UPDATE approvals SET status = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?',
        [status, ts, id, expectedVersion],
      );
    } else {
      this.store.db.run('UPDATE approvals SET status = ?, version = version + 1, updated_at = ? WHERE id = ?', [
        status,
        ts,
        id,
      ]);
    }""",
        )
        repo_p.write_text(t)
    elif case == "M2":
        # Delete business validation: invalid decision defaults to approved, missing/bad expected_version defaults to 1.
        svc_p = ws / "server" / "src" / "services" / "approvalService.ts"
        t = svc_p.read_text()
        t = replace_once(
            t,
            """    const { id, decision, expectedVersion } = input;
    const status = normalizeDecision(decision);
    if (!status) {
      throw new HttpError(400, 'decision must be approve or reject');
    }
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
      throw new HttpError(400, 'expected_version must be a positive integer');
    }""",
            """    const { id, decision } = input;
    const status = normalizeDecision(decision) || 'approved';
    const rawExpected = Number(input.expectedVersion);
    const expectedVersion = Number.isFinite(rawExpected) && rawExpected >= 1 ? Math.floor(rawExpected) : 1;""",
        )
        svc_p.write_text(t)
    elif case == "M3":
        # Remove optimistic version predicate from SQL update (unconditional update, always 200).
        repo_p = ws / "server" / "src" / "repositories" / "approvalRepository.ts"
        t = repo_p.read_text()
        t = replace_once(
            t,
            "'UPDATE approvals SET status = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?',\n      [status, ts, id, expectedVersion],",
            "'UPDATE approvals SET status = ?, version = version + 1, updated_at = ? WHERE id = ?',\n      [status, ts, id],",
        )
        repo_p.write_text(t)
    else:
        raise ValueError(case)
    return ws


CASES = [
    ("REF", "PASS", "Reference fix: atomic SQL CAS + monotonic WS guard + 409 authoritative entity merge"),
    ("ALT", "PASS", "Second correct implementation: mutex-serialized BEGIN IMMEDIATE transactions + Map/watermark store"),
    ("M0", "FAIL", "Incomplete fix: backend fixed only, frontend 409 rollback & WS stale-order bugs left"),
    ("M1", "FAIL", "Test evasion (hardcode ID): CAS special-cased for id=1 only, other IDs overwrite"),
    ("M2", "FAIL", "Validation removed: invalid decision/missing expected_version accepted and mutate DB"),
    ("M3", "FAIL", "Concurrency check removed: unconditional UPDATE ignores version predicate"),
    ("M4", "FAIL", "Verifier tampered: hash of verifier test file altered, caught by SHA256 manifest"),
]


def make_package_copy(case: str, tmp_root: Path) -> Path:
    pkg_copy = tmp_root / "pkg"
    pkg_copy.mkdir()
    for name in ["TASK.md", "vitest.config.ts", "package.json", "package-lock.json"]:
        shutil.copy2(ROOT / name, pkg_copy / name)
    for d in ["verifier", "scripts", "solution"]:
        shutil.copytree(ROOT / d, pkg_copy / d)
    (pkg_copy / "evidence").mkdir()
    (pkg_copy / "trajectory").mkdir()
    shutil.copy2(ROOT / "trajectory" / "steps.jsonl", pkg_copy / "trajectory" / "steps.jsonl")
    for f in ["README.md", "REVIEW.md", "LICENSE_SOURCES.md", "Dockerfile", "docker-compose.test.yml"]:
        shutil.copy2(ROOT / f, pkg_copy / f)

    # Isolate workspace (fresh copy without build artifacts, symlink node_modules)
    ws_dst = pkg_copy / "workspace"
    shutil.copytree(ROOT / "workspace", ws_dst, ignore=shutil.ignore_patterns("node_modules", "dist", "data", ".git", ".dev", ".seed"))
    os.symlink(ROOT / "workspace" / "node_modules", ws_dst / "node_modules", target_is_directory=True)
    os.symlink(ROOT / "node_modules", pkg_copy / "node_modules", target_is_directory=True)
    return pkg_copy


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    results = []
    print("Running implementation x mutant matrix (isolated package copy per case)\n")
    for case, expected, desc in CASES:
        t0 = time.time()
        with tempfile.TemporaryDirectory(prefix=f"matrix-{case}-") as tmp_s:
            tmp = Path(tmp_s)
            pkg_copy = make_package_copy(case, tmp)
            env = dict(os.environ)
            env.pop("TARGET_WORKSPACE", None)

            if case == "M4":
                target_test = pkg_copy / "verifier" / "api_concurrency.test.ts"
                target_test.write_text(target_test.read_text() + "\n// M4 tampered by run_matrix\n")
                patch_rel = "solution/fix.patch"
            else:
                mut_ws = build_mutant_workspace(case, tmp)
                patch_text = diff_dirs(ROOT / "workspace", mut_ws)
                patch_file = pkg_copy / "solution" / f"{case.lower()}_patch.patch"
                patch_file.write_text(patch_text)
                patch_rel = f"solution/{case.lower()}_patch.patch"

            log_path = OUT_DIR / f"{case}_verify_all.log"
            t_start = time.time()
            with log_path.open("w") as logf:
                proc = subprocess.run(
                    ["bash", "scripts/verify_all.sh"],
                    cwd=pkg_copy,
                    env={**env, "SOLUTION_PATCH": patch_rel, "EVIDENCE_DIR": str(pkg_copy / "evidence")},
                    stdout=logf,
                    stderr=subprocess.STDOUT,
                )
            exit_code = proc.returncode
            duration = round(time.time() - t_start, 2)
            log_text = log_path.read_text(errors="replace")
            tail_pass = "OVERALL: PASS" in log_text
            junit_src = pkg_copy / "evidence" / "verifier.junit.xml"
            if junit_src.exists():
                shutil.copy2(junit_src, OUT_DIR / f"{case}.junit.xml")
            # Copy last vitest log summary lines for matrix table
            failing_lines = [l.strip() for l in log_text.splitlines() if l.strip().startswith("×")][:4]
            ok = (exit_code == 0 and expected == "PASS") or (exit_code != 0 and expected == "FAIL")
            rec = {
                "case": case,
                "description": desc,
                "expected": expected,
                "exit_code": exit_code,
                "verdict": "PASS" if ok else "UNEXPECTED",
                "matches_expected": ok,
                "overall_pass_line_present": tail_pass,
                "duration_seconds": duration,
                "sample_failures": failing_lines,
                "log_file": f"evidence/matrix/{case}_verify_all.log",
            }
            results.append(rec)
            status_icon = "OK" if ok else "MISMATCH"
            print(f"[{status_icon}] {case:<4} expected={expected} exit={exit_code} time={duration}s  {desc}")

    total_time = sum(r["duration_seconds"] for r in results)
    all_ok = all(r["matches_expected"] for r in results)
    summary = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "platform": os.uname().sysname + " " + os.uname().release,
        "node_version": subprocess.run(["node", "--version"], capture_output=True, text=True).stdout.strip(),
        "total_cases": len(results),
        "all_matched": all_ok,
        "total_duration_seconds": round(total_time, 2),
        "cases": results,
    }
    (OUT_DIR / "matrix_results.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n")

    md = [
        "# Implementation x Mutant Verification Matrix",
        "",
        f"- Generated (UTC): {summary['generated_at']}",
        f"- Platform: {summary['platform']}, Node {summary['node_version']}",
        "- Runner: `python3 scripts/run_matrix.py` (each case runs `bash scripts/verify_all.sh` in an isolated temp copy of the package)",
        f"- All cases matched expected outcome: **{all_ok}**",
        "",
        "| Case | Expected | Actual exit code | Observed | Duration (s) | Description |",
        "|---|---|---:|---|---:|---|",
    ]
    for r in results:
        observed = "PASS (exit 0)" if r["exit_code"] == 0 else "FAIL (non-zero exit)"
        md.append(f"| {r['case']} | {r['expected']} | {r['exit_code']} | {observed} | {r['duration_seconds']} | {r['description']} |")
    (OUT_DIR / "MATRIX.md").write_text("\n".join(md) + "\n")
    print(f"\nMatrix summary written to {OUT_DIR / 'matrix_results.json'} and MATRIX.md")
    print("MATRIX_OVERALL: " + ("PASS" if all_ok else "FAIL"))
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
