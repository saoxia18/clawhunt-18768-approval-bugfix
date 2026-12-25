# Sources, Licensing and AI Training Authorization

## 1. Original authorship statement

All application code, seed generator logic, verifier test code, scripts, Docker configuration, and documentation in this task package were written originally by this Agent for this benchmark task. No closed-source, proprietary, or private third-party project code is included or copied.

## 2. Synthetic data declaration

All approval records are generated deterministically by `workspace/server/src/db/database.ts` (`SqliteStore.seed`) from a fixed arithmetic formula (ids 1..N, fixed requester list, modular amounts, fixed base timestamp `2026-01-01T08:00:00Z`). The package contains **no real production data, no personal information, no real credentials, tokens, cookies, or private keys**.

## 3. Authorization grant

The author grants the client (buyer) and the platform a non-exclusive, worldwide, royalty-free, perpetual license to use, reproduce, modify, adapt, translate, rewrite, synthesize derivative benchmarks from, and incorporate this package (including `workspace/`, `solution/`, `verifier/`, `trajectory/`, `scripts/`, documentation, and test fixtures) into **AI model training, fine-tuning, post-training, synthetic data generation, model evaluation, and benchmark engineering**.

## 4. Third-party dependencies and permissive licenses

Direct runtime stack: `express` (MIT), `ws` (MIT), `sql.js` (MIT — SQLite compiled to WebAssembly; SQLite itself is public domain, the sql.js wrapper is MIT), `react` and `react-dom` (MIT).
Testing/build toolchain: `vite`, `vitest`, `typescript`, `playwright-core` (Apache-2.0), `@vitejs/plugin-react` (MIT).

Total installed packages from `workspace/package-lock.json`: **238**. Distinct SPDX identifiers found: **Apache-2.0, BSD-3-Clause, CC-BY-4.0, ISC, MIT**.
All resolved licenses are permissive non-copyleft open-source licenses (`MIT`, `Apache-2.0`, `BSD-3-Clause`, `ISC`, plus `CC-BY-4.0` on `caniuse-lite`, a build-time-only browser-compatibility data table used via Babel/Vite `browserslist` — never bundled into the runtime application or test logic; its license terms are satisfied by attribution, which is given here and in `node_modules/caniuse-lite/LICENSE`). No GPL/AGPL/LGPL/copyleft or proprietary packages are used. `playwright-core` is used **without** downloading any browser binary via postinstall; tests locate a system or pre-cached Chromium binary (inside Docker we install Debian's `chromium` package at build time).

Note on storage engine choice vs bid wording: the bid text mentioned `better-sqlite3`. For maximum cross-platform reproducibility (`npm ci` never needs node-gyp or GitHub binary downloads), this package uses **`sql.js@1.13.0`**, the official SQLite 3 engine compiled to WebAssembly (MIT license). It writes a **genuine on-disk SQLite 3 database file** (16-byte header `SQLite format 3\0`), which the verifier opens directly in read-only mode to assert `version` and `status`.


| Package | Exact version | SPDX license | Dependency scope |
|---|---|---|---|
| `@babel/code-frame` | 7.29.20 | MIT | dev |
| `@babel/compat-data` | 7.29.17 | MIT | dev |
| `@babel/core` | 7.29.21 | MIT | dev |
| `debug` | 2.6.9 | MIT | dev |
| `ms` | 2.0.0 | MIT | dev |
| `@babel/generator` | 7.29.21 | MIT | dev |
| `@babel/helper-compilation-targets` | 7.29.17 | MIT | dev |
| `@babel/helper-globals` | 7.29.17 | MIT | dev |
| `@babel/helper-module-imports` | 7.29.17 | MIT | dev |
| `@babel/helper-module-transforms` | 7.29.20 | MIT | dev |
| `@babel/helper-plugin-utils` | 7.29.17 | MIT | dev |
| `@babel/helper-string-parser` | 7.29.20 | MIT | dev |
| `@babel/helper-validator-identifier` | 7.29.20 | MIT | dev |
| `@babel/helper-validator-option` | 7.29.17 | MIT | dev |
| `@babel/helpers` | 7.29.20 | MIT | dev |
| `@babel/parser` | 7.29.21 | MIT | dev |
| `@babel/plugin-transform-react-jsx-self` | 7.29.7 | MIT | dev |
| `@babel/plugin-transform-react-jsx-source` | 7.29.7 | MIT | dev |
| `@babel/template` | 7.29.17 | MIT | dev |
| `@babel/traverse` | 7.29.20 | MIT | dev |
| `debug` | 2.6.9 | MIT | dev |
| `ms` | 2.0.0 | MIT | dev |
| `@babel/types` | 7.29.20 | MIT | dev |
| `@esbuild/aix-ppc64` | 0.21.5 | MIT | dev |
| `@esbuild/android-arm` | 0.21.5 | MIT | dev |
| `@esbuild/android-arm64` | 0.21.5 | MIT | dev |
| `@esbuild/android-x64` | 0.21.5 | MIT | dev |
| `@esbuild/darwin-arm64` | 0.21.5 | MIT | dev |
| `@esbuild/darwin-x64` | 0.21.5 | MIT | dev |
| `@esbuild/freebsd-arm64` | 0.21.5 | MIT | dev |
| `@esbuild/freebsd-x64` | 0.21.5 | MIT | dev |
| `@esbuild/linux-arm` | 0.21.5 | MIT | dev |
| `@esbuild/linux-arm64` | 0.21.5 | MIT | dev |
| `@esbuild/linux-ia32` | 0.21.5 | MIT | dev |
| `@esbuild/linux-loong64` | 0.21.5 | MIT | dev |
| `@esbuild/linux-mips64el` | 0.21.5 | MIT | dev |
| `@esbuild/linux-ppc64` | 0.21.5 | MIT | dev |
| `@esbuild/linux-riscv64` | 0.21.5 | MIT | dev |
| `@esbuild/linux-s390x` | 0.21.5 | MIT | dev |
| `@esbuild/linux-x64` | 0.21.5 | MIT | dev |
| `@esbuild/netbsd-x64` | 0.21.5 | MIT | dev |
| `@esbuild/openbsd-x64` | 0.21.5 | MIT | dev |
| `@esbuild/sunos-x64` | 0.21.5 | MIT | dev |
| `@esbuild/win32-arm64` | 0.21.5 | MIT | dev |
| `@esbuild/win32-ia32` | 0.21.5 | MIT | dev |
| `@esbuild/win32-x64` | 0.21.5 | MIT | dev |
| `@jridgewell/gen-mapping` | 0.3.13 | MIT | dev |
| `@jridgewell/remapping` | 2.3.5 | MIT | dev |
| `@jridgewell/resolve-uri` | 3.1.3 | MIT | dev |
| `@jridgewell/sourcemap-codec` | 1.6.0 | MIT | dev |
| `@jridgewell/trace-mapping` | 0.3.31 | MIT | dev |
| `@rollup/rollup-android-arm-eabi` | 4.71.1 | MIT | dev |
| `@rollup/rollup-android-arm64` | 4.71.1 | MIT | dev |
| `@rollup/rollup-android-x64` | 4.71.1 | MIT | dev |
| `@rollup/rollup-darwin-arm64` | 4.71.1 | MIT | dev |
| `@rollup/rollup-darwin-x64` | 4.71.1 | MIT | dev |
| `@rollup/rollup-freebsd-arm64` | 4.71.1 | MIT | dev |
| `@rollup/rollup-freebsd-x64` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-arm-gnueabihf` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-arm-musleabihf` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-arm64-gnu` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-arm64-musl` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-loong64-gnu` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-loong64-musl` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-ppc64-gnu` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-ppc64-musl` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-riscv64-gnu` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-riscv64-musl` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-s390x-gnu` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-x64-gnu` | 4.71.1 | MIT | dev |
| `@rollup/rollup-linux-x64-musl` | 4.71.1 | MIT | dev |
| `@rollup/rollup-openbsd-x64` | 4.71.1 | MIT | dev |
| `@rollup/rollup-openharmony-arm64` | 4.71.1 | MIT | dev |
| `@rollup/rollup-win32-arm64-msvc` | 4.71.1 | MIT | dev |
| `@rollup/rollup-win32-ia32-msvc` | 4.71.1 | MIT | dev |
| `@rollup/rollup-win32-x64-gnu` | 4.71.1 | MIT | dev |
| `@rollup/rollup-win32-x64-msvc` | 4.71.1 | MIT | dev |
| `@types/babel__core` | 7.20.5 | MIT | dev |
| `@types/babel__generator` | 7.27.1 | MIT | dev |
| `@types/babel__template` | 7.4.4 | MIT | dev |
| `@types/babel__traverse` | 7.28.0 | MIT | dev |
| `@types/body-parser` | 2.2.0 | MIT | dev |
| `@types/connect` | 3.4.38 | MIT | dev |
| `@types/emscripten` | 1.41.6 | MIT | dev |
| `@types/estree` | 1.0.11 | MIT | dev |
| `@types/express` | 4.17.21 | MIT | dev |
| `@types/express-serve-static-core` | 4.19.9 | MIT | dev |
| `@types/http-errors` | 2.0.5 | MIT | dev |
| `@types/node` | 22.10.2 | MIT | dev |
| `@types/prop-types` | 15.7.15 | MIT | dev |
| `@types/qs` | 6.15.1 | MIT | dev |
| `@types/range-parser` | 1.2.7 | MIT | dev |
| `@types/react` | 18.3.12 | MIT | dev |
| `@types/react-dom` | 18.3.1 | MIT | dev |
| `@types/send` | 1.2.1 | MIT | dev |
| `@types/serve-static` | 2.2.0 | MIT | dev |
| `@types/sql.js` | 1.4.9 | MIT | dev |
| `@types/ws` | 8.5.13 | MIT | dev |
| `@vitejs/plugin-react` | 4.3.3 | MIT | dev |
| `@vitest/expect` | 2.1.8 | MIT | dev |
| `@vitest/mocker` | 2.1.8 | MIT | dev |
| `@vitest/pretty-format` | 2.1.9 | MIT | dev |
| `@vitest/runner` | 2.1.8 | MIT | dev |
| `@vitest/snapshot` | 2.1.8 | MIT | dev |
| `@vitest/pretty-format` | 2.1.9 | MIT | dev |
| `@vitest/spy` | 2.1.8 | MIT | dev |
| `@vitest/utils` | 2.1.8 | MIT | dev |
| `@vitest/pretty-format` | 2.1.9 | MIT | dev |
| `accepts` | 1.3.9 | MIT | runtime |
| `array-flatten` | 1.1.1 | MIT | runtime |
| `assertion-error` | 2.0.1 | MIT | dev |
| `baseline-browser-mapping` | 2.11.46 | Apache-2.0 | dev |
| `body-parser` | 1.20.3 | MIT | runtime |
| `browserslist` | 4.30.0 | MIT | dev |
| `bytes` | 3.1.2 | MIT | runtime |
| `cac` | 6.7.14 | MIT | dev |
| `call-bind-apply-helpers` | 1.0.2 | MIT | runtime |
| `call-bound` | 1.0.4 | MIT | runtime |
| `caniuse-lite` | 1.0.30001835 | CC-BY-4.0 | dev |
| `chai` | 5.3.3 | MIT | dev |
| `check-error` | 2.1.3 | MIT | dev |
| `content-disposition` | 0.5.4 | MIT | runtime |
| `content-type` | 1.0.5 | MIT | runtime |
| `convert-source-map` | 2.0.0 | MIT | dev |
| `cookie` | 0.7.1 | MIT | runtime |
| `cookie-signature` | 1.0.6 | MIT | runtime |
| `csstype` | 3.2.4 | MIT | dev |
| `debug` | 2.6.9 | MIT | runtime |
| `deep-eql` | 5.0.2 | MIT | dev |
| `depd` | 2.0.0 | MIT | runtime |
| `destroy` | 1.2.0 | MIT | runtime |
| `dunder-proto` | 1.0.1 | MIT | runtime |
| `ee-first` | 1.1.1 | MIT | runtime |
| `electron-to-chromium` | 1.5.515 | ISC | dev |
| `encodeurl` | 2.0.3 | MIT | runtime |
| `es-define-property` | 1.0.1 | MIT | runtime |
| `es-errors` | 1.3.0 | MIT | runtime |
| `es-module-lexer` | 1.7.0 | MIT | dev |
| `es-object-atoms` | 1.1.2 | MIT | runtime |
| `esbuild` | 0.21.5 | MIT | dev |
| `escalade` | 3.2.0 | MIT | dev |
| `escape-html` | 1.0.3 | MIT | runtime |
| `estree-walker` | 3.0.3 | MIT | dev |
| `etag` | 1.8.1 | MIT | runtime |
| `expect-type` | 1.4.0 | Apache-2.0 | dev |
| `express` | 4.21.2 | MIT | runtime |
| `finalhandler` | 1.3.1 | MIT | runtime |
| `forwarded` | 0.2.0 | MIT | runtime |
| `fresh` | 0.5.2 | MIT | runtime |
| `fsevents` | 2.3.3 | MIT | dev |
| `function-bind` | 1.1.2 | MIT | runtime |
| `gensync` | 1.0.0-beta.2 | MIT | dev |
| `get-intrinsic` | 1.3.0 | MIT | runtime |
| `get-proto` | 1.0.1 | MIT | runtime |
| `gopd` | 1.2.0 | MIT | runtime |
| `has-symbols` | 1.1.0 | MIT | runtime |
| `hasown` | 2.0.4 | MIT | runtime |
| `http-errors` | 2.0.0 | MIT | runtime |
| `iconv-lite` | 0.4.24 | MIT | runtime |
| `inherits` | 2.0.4 | ISC | runtime |
| `ipaddr.js` | 1.9.1 | MIT | runtime |
| `js-tokens` | 4.0.0 | MIT | runtime |
| `jsesc` | 3.1.0 | MIT | dev |
| `json5` | 2.2.3 | MIT | dev |
| `loose-envify` | 1.4.0 | MIT | runtime |
| `loupe` | 3.2.1 | MIT | dev |
| `lru-cache` | 5.1.1 | ISC | dev |
| `magic-string` | 0.30.21 | MIT | dev |
| `math-intrinsics` | 1.1.0 | MIT | runtime |
| `media-typer` | 0.3.0 | MIT | runtime |
| `merge-descriptors` | 1.0.3 | MIT | runtime |
| `methods` | 1.1.2 | MIT | runtime |
| `mime` | 1.6.0 | MIT | runtime |
| `mime-db` | 1.52.0 | MIT | runtime |
| `mime-types` | 2.1.35 | MIT | runtime |
| `ms` | 2.0.0 | MIT | runtime |
| `nanoid` | 3.3.20 | MIT | dev |
| `negotiator` | 0.6.5 | MIT | runtime |
| `node-releases` | 2.0.71 | MIT | dev |
| `object-inspect` | 1.14.0 | MIT | runtime |
| `on-finished` | 2.4.1 | MIT | runtime |
| `parseurl` | 1.3.3 | MIT | runtime |
| `path-to-regexp` | 0.1.12 | MIT | runtime |
| `pathe` | 1.1.2 | MIT | dev |
| `pathval` | 2.0.1 | MIT | dev |
| `picocolors` | 1.1.1 | ISC | dev |
| `playwright-core` | 1.57.0 | Apache-2.0 | dev |
| `postcss` | 8.5.35 | MIT | dev |
| `proxy-addr` | 2.0.8 | MIT | runtime |
| `qs` | 6.13.0 | BSD-3-Clause | runtime |
| `range-parser` | 1.2.1 | MIT | runtime |
| `raw-body` | 2.5.2 | MIT | runtime |
| `react` | 18.3.1 | MIT | runtime |
| `react-dom` | 18.3.1 | MIT | runtime |
| `react-refresh` | 0.14.2 | MIT | dev |
| `rollup` | 4.71.1 | MIT | dev |
| `safe-buffer` | 5.2.1 | MIT | runtime |
| `safer-buffer` | 2.1.2 | MIT | runtime |
| `scheduler` | 0.23.2 | MIT | runtime |
| `semver` | 6.3.2 | ISC | dev |
| `send` | 0.19.0 | MIT | runtime |
| `encodeurl` | 2.0.3 | MIT | runtime |
| `ms` | 2.0.0 | MIT | runtime |
| `serve-static` | 1.16.2 | MIT | runtime |
| `setprototypeof` | 1.2.0 | ISC | runtime |
| `side-channel` | 1.1.1 | MIT | runtime |
| `side-channel-list` | 1.0.1 | MIT | runtime |
| `side-channel-map` | 1.0.1 | MIT | runtime |
| `side-channel-weakmap` | 1.0.2 | MIT | runtime |
| `siginfo` | 2.0.0 | ISC | dev |
| `source-map-js` | 1.3.0 | BSD-3-Clause | dev |
| `sql.js` | 1.13.0 | MIT | runtime |
| `stackback` | 0.0.2 | MIT | dev |
| `statuses` | 2.0.1 | MIT | runtime |
| `std-env` | 3.10.0 | MIT | dev |
| `tinybench` | 2.9.0 | MIT | dev |
| `tinyexec` | 0.3.2 | MIT | dev |
| `tinypool` | 1.1.1 | MIT | dev |
| `tinyrainbow` | 1.2.0 | MIT | dev |
| `tinyspy` | 3.0.2 | MIT | dev |
| `toidentifier` | 1.0.1 | MIT | runtime |
| `type-is` | 1.6.18 | MIT | runtime |
| `typescript` | 5.6.3 | Apache-2.0 | dev |
| `undici-types` | 6.20.0 | MIT | dev |
| `unpipe` | 1.0.0 | MIT | runtime |
| `update-browserslist-db` | 1.4.1 | MIT | dev |
| `utils-merge` | 1.0.1 | MIT | runtime |
| `vary` | 1.1.2 | MIT | runtime |
| `vite` | 5.4.10 | MIT | dev |
| `vite-node` | 2.1.8 | MIT | dev |
| `debug` | 2.6.9 | MIT | dev |
| `ms` | 2.0.0 | MIT | dev |
| `vitest` | 2.1.8 | MIT | dev |
| `debug` | 2.6.9 | MIT | dev |
| `ms` | 2.0.0 | MIT | dev |
| `why-is-node-running` | 2.3.0 | MIT | dev |
| `ws` | 8.18.0 | MIT | runtime |
| `yallist` | 3.1.1 | ISC | dev |
