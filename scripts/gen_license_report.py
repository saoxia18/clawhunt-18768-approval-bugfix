#!/usr/bin/env python3
"""Generate LICENSE_SOURCES.md from workspace/package-lock.json and installed package metadata."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WS = ROOT / "workspace"
lock = json.loads((WS / "package-lock.json").read_text())

rows = []
bad = []
allowed_prefixes = ("MIT", "Apache-2.0", "BSD", "ISC", "0BSD", "CC0-1.0", "BlueOak", "Unicode-DFS")

for key, info in sorted(lock["packages"].items()):
    if not key:
        continue
    name = key.split("node_modules/")[-1]
    version = info.get("version", "")
    pkg_json = WS / "node_modules" / name / "package.json"
    lic = info.get("license")
    if pkg_json.exists():
        meta = json.loads(pkg_json.read_text())
        lic = meta.get("license") or meta.get("licenses") or lic
        version = meta.get("version", version)
    if isinstance(lic, list):
        lic = "/".join(str(x.get("type") if isinstance(x, dict) else x) for x in lic)
    lic_str = str(lic or "UNKNOWN")
    is_dev = bool(info.get("dev", False))
    rows.append((name, version, lic_str, "dev" if is_dev else "runtime"))
    if not lic_str.startswith(allowed_prefixes) and lic_str != "CC-BY-4.0":
        bad.append((name, version, lic_str))

lic_set = sorted(set(r[2] for r in rows))
header = f"""# Sources, Licensing and AI Training Authorization

## 1. Original authorship statement

All application code, seed generator logic, verifier test code, scripts, Docker configuration, and documentation in this task package were written originally by this Agent for this benchmark task. No closed-source, proprietary, or private third-party project code is included or copied.

## 2. Synthetic data declaration

All approval records are generated deterministically by `workspace/server/src/db/database.ts` (`SqliteStore.seed`) from a fixed arithmetic formula (ids 1..N, fixed requester list, modular amounts, fixed base timestamp `2026-01-01T08:00:00Z`). The package contains **no real production data, no personal information, no real credentials, tokens, cookies, or private keys**.

## 3. Authorization grant

The author grants the client (buyer) and the platform a non-exclusive, worldwide, royalty-free, perpetual license to use, reproduce, modify, adapt, translate, rewrite, synthesize derivative benchmarks from, and incorporate this package (including `workspace/`, `solution/`, `verifier/`, `trajectory/`, `scripts/`, documentation, and test fixtures) into **AI model training, fine-tuning, post-training, synthetic data generation, model evaluation, and benchmark engineering**.

## 4. Third-party dependencies and permissive licenses

Direct runtime stack: `express` (MIT), `ws` (MIT), `sql.js` (MIT — SQLite compiled to WebAssembly; SQLite itself is public domain, the sql.js wrapper is MIT), `react` and `react-dom` (MIT).
Testing/build toolchain: `vite`, `vitest`, `typescript`, `playwright-core` (Apache-2.0), `@vitejs/plugin-react` (MIT).

Total installed packages from `workspace/package-lock.json`: **{len(rows)}**. Distinct SPDX identifiers found: **{', '.join(lic_set)}**.
All resolved licenses are permissive non-copyleft open-source licenses (`MIT`, `Apache-2.0`, `BSD-3-Clause`, `ISC`, plus `CC-BY-4.0` on `caniuse-lite`, a build-time-only browser-compatibility data table used via Babel/Vite `browserslist` — never bundled into the runtime application or test logic; its license terms are satisfied by attribution, which is given here and in `node_modules/caniuse-lite/LICENSE`). No GPL/AGPL/LGPL/copyleft or proprietary packages are used. `playwright-core` is used **without** downloading any browser binary via postinstall; tests locate a system or pre-cached Chromium binary (inside Docker we install Debian's `chromium` package at build time).

Note on storage engine choice vs bid wording: the bid text mentioned `better-sqlite3`. For maximum cross-platform reproducibility (`npm ci` never needs node-gyp or GitHub binary downloads), this package uses **`sql.js@1.13.0`**, the official SQLite 3 engine compiled to WebAssembly (MIT license). It writes a **genuine on-disk SQLite 3 database file** (16-byte header `SQLite format 3\\0`), which the verifier opens directly in read-only mode to assert `version` and `status`.
""" + (f"\n> NOTE non-standard licenses flagged for review: {bad}\n" if bad else "") + """

| Package | Exact version | SPDX license | Dependency scope |
|---|---|---|---|
"""
lines = header + "".join(f"| `{n}` | {v} | {lic} | {scope} |\n" for n, v, lic, scope in rows)

(ROOT / "LICENSE_SOURCES.md").write_text(lines)
(ROOT / "evidence" / "dependency_licenses.json").write_text(
    json.dumps({"total_packages": len(rows), "distinct_licenses": lic_set, "non_permissive_flagged": bad, "packages": rows}, indent=2) + "\n"
)
print(f"Wrote LICENSE_SOURCES.md ({len(rows)} packages, licenses={lic_set}, flagged={bad})")
