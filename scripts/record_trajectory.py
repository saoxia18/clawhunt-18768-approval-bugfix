#!/usr/bin/env python3
"""Record trajectory/steps.jsonl from real sequential command executions (no synthetic entries)."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "trajectory" / "steps.jsonl"

REPRO_SCRIPT = r'''
import json, os, subprocess, sys, time, urllib.request, urllib.error, concurrent.futures as cf
ws = sys.argv[1]
env = dict(os.environ, PORT="0", DB_PATH=os.path.join(ws, "data", "repro.sqlite"))
p = subprocess.Popen(["node", "server/dist/index.js"], cwd=ws, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
base = None
import threading
buf = []
def reader():
    global base
    for line in p.stdout:
        buf.append(line.rstrip())
        if "localhost:" in line and base is None:
            base = "http://" + line.strip().split("http://", 1)[1]
t = threading.Thread(target=reader, daemon=True)
t.start()
deadline = time.time() + 20
while base is None and time.time() < deadline:
    time.sleep(0.1)
try:
    if base is None:
        print("server failed to start:", "\n".join(buf))
        sys.exit(2)
    print("server log:", buf[-1] if buf else "")
    def send(d):
        req = urllib.request.Request(base + "/api/approvals/1/decide", data=json.dumps({"decision": d, "expected_version": 1}).encode(), headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req) as r:
                body = json.loads(r.read())
                return r.status, body.get("status"), body.get("version")
        except urllib.error.HTTPError as e:
            body = json.loads(e.read())
            return e.code, body.get("approval", {}).get("status"), body.get("current_version")
    with cf.ThreadPoolExecutor(max_workers=2) as ex:
        results = list(ex.map(send, ["approve", "reject"]))
    with urllib.request.urlopen(base + "/api/approvals/1") as r:
        final_item = json.loads(r.read())
    print("two concurrent POST results (status, body_status, version):", results)
    print("final GET /api/approvals/1 status/version:", final_item["status"], final_item["version"])
    codes = sorted(r[0] for r in results)
    assert codes == [200, 409], f"EXPECTED BUG REPRO: got HTTP codes {codes} instead of [200, 409]"
    sys.exit(0)
finally:
    p.terminate()
    try:
        p.wait(timeout=5)
    except Exception:
        p.kill()
'''


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    if OUT.exists():
        OUT.unlink()

    steps = []

    def append_step(phase, cmd, cwd, proc, dur_ms, command_label=None):
        step = {
            "step": len(steps) + 1,
            "phase": phase,
            "timestamp_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "cwd": str(cwd).replace(str(ROOT), "<pkg_root>"),
            "command": command_label or (cmd if isinstance(cmd, str) else " ".join(cmd)),
            "exit_code": proc.returncode,
            "duration_ms": dur_ms,
            "output_excerpt": ((proc.stdout or "") + (proc.stderr or ""))[-3500:],
        }
        steps.append(step)
        with OUT.open("a") as f:
            f.write(json.dumps(step, ensure_ascii=False) + "\n")
        print(f"step={step['step']} phase={phase} exit={proc.returncode} time_ms={dur_ms}")
        return step

    def run(phase, cmd, cwd, timeout=600, shell=False, command_label=None):
        t0 = time.time()
        proc = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout, shell=shell)
        return append_step(phase, cmd, cwd, proc, round((time.time() - t0) * 1000), command_label)

    with tempfile.TemporaryDirectory(prefix="trajectory-") as tmp_s:
        tmp = Path(tmp_s)
        ws_copy = tmp / "workspace"
        shutil.copytree(
            ROOT / "workspace",
            ws_copy,
            ignore=shutil.ignore_patterns("node_modules", "dist", "data", "server/dist", "server/.dev", "server/.seed", ".git"),
        )
        os.symlink(ROOT / "workspace" / "node_modules", ws_copy / "node_modules", target_is_directory=True)

        run("check_runtime", ["node", "--version"], ROOT)
        run("build_and_seed_starter", "npm run build && npm run db:seed", ws_copy, shell=True)

        repro_file = tmp / "repro_concurrency.py"
        repro_file.write_text(REPRO_SCRIPT)
        run("reproduce_concurrency_lost_update", ["python3", str(repro_file), str(ws_copy)], ws_copy)

        env = dict(os.environ, TARGET_WORKSPACE=str(ws_copy), EVIDENCE_DIR=str(tmp / "ev"))
        t0 = time.time()
        proc = subprocess.run(
            ["npx", "vitest", "run", "verifier/ws_ordering.test.ts", "verifier/api_concurrency.test.ts", "--reporter=default"],
            cwd=ROOT, env=env, capture_output=True, text=True, timeout=600,
        )
        append_step("run_verifier_against_starter_to_confirm_bugs", "TARGET_WORKSPACE=<starter_tmp_ws> npx vitest run verifier/ws_ordering.test.ts verifier/api_concurrency.test.ts --reporter=default", ROOT, proc, round((time.time() - t0) * 1000))

        for rel, rng in [
            ("server/src/services/approvalService.ts", "1,75p"),
            ("server/src/repositories/approvalRepository.ts", "40,70p"),
            ("web/src/store/approvalsStore.ts", "40,140p"),
        ]:
            run(f"inspect_source:{rel}", ["sed", "-n", rng, rel], ws_copy)

        run("apply_reference_patch", ["patch", "-p1", "-i", str(ROOT / "solution" / "fix.patch")], ws_copy)
        run("typecheck_after_fix", "npm run typecheck", ws_copy, shell=True)

        traj_ev = ROOT / "evidence" / "trajectory"
        traj_ev.mkdir(parents=True, exist_ok=True)
        env2 = dict(os.environ, TARGET_WORKSPACE=str(ws_copy), EVIDENCE_DIR=str(traj_ev))
        t0 = time.time()
        proc = subprocess.run(
            ["npx", "vitest", "run", "verifier", "--reporter=default", "--reporter=junit", f"--outputFile.junit={traj_ev}/trajectory.junit.xml"],
            cwd=ROOT, env=env2, capture_output=True, text=True, timeout=600,
        )
        step = append_step("rerun_full_verifier_after_fix", "TARGET_WORKSPACE=<patched_tmp_ws> npx vitest run verifier --reporter=default --reporter=junit --outputFile.junit=evidence/trajectory/trajectory.junit.xml", ROOT, proc, round((time.time() - t0) * 1000))

    exits = [s["exit_code"] for s in steps]
    print("exit codes sequence:", exits)
    # Expected pattern: env 0, build 0, starter concurrency repro non-zero, starter verifier non-zero, 3 reads 0, patch 0, typecheck 0, final verifier 0
    if exits[0] != 0 or exits[1] != 0 or exits[2] == 0 or exits[3] == 0 or any(c != 0 for c in exits[4:]):
        print("Unexpected trajectory outcome pattern", file=sys.stderr)
        return 1
    print(f"Recorded {len(steps)} real steps into {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
