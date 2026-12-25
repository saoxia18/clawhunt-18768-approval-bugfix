import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { performance } from 'node:perf_hooks';
import { pkgRoot, readJson, startTargetServer, type StartedTarget } from './helpers/serverHarness';

let srv: StartedTarget;

beforeAll(async () => {
  srv = await startTargetServer({ seedCount: 1000 });
}, 120000);

afterAll(async () => {
  await srv?.stop();
});

describe('AC-05 Pagination performance under 1000 rows', () => {
  it('list_endpoint_p95_over_100_requests_under_200ms [AC-05-PERF-1000]', async () => {
    const check = await readJson(`${srv.baseUrl}/api/approvals?page=1&pageSize=20`);
    expect(check.status).toBe(200);
    expect(check.body.total).toBe(1000);
    expect(check.body.items.length).toBe(20);

    for (let i = 0; i < 10; i++) {
      await readJson(`${srv.baseUrl}/api/approvals?page=${i + 1}&pageSize=20`);
    }

    const samples: number[] = [];
    for (let i = 0; i < 100; i++) {
      const page = (i % 50) + 1;
      const t0 = performance.now();
      const res = await readJson(`${srv.baseUrl}/api/approvals?page=${page}&pageSize=20`);
      const dt = performance.now() - t0;
      expect(res.status).toBe(200);
      expect(res.body.items.length).toBe(20);
      samples.push(dt);
    }

    const sorted = [...samples].sort((a, b) => a - b);
    const pct = (p: number) => Number(sorted[Math.ceil((p / 100) * sorted.length) - 1].toFixed(3));
    const mean = Number((sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(3));
    const report = {
      timestamp: new Date().toISOString(),
      node_version: process.version,
      dataset_rows: 1000,
      requests: 100,
      page_size: 20,
      threshold_p95_ms: 200,
      p50_ms: pct(50),
      p95_ms: pct(95),
      p99_ms: pct(99),
      min_ms: Number(sorted[0].toFixed(3)),
      max_ms: Number(sorted[sorted.length - 1].toFixed(3)),
      mean_ms: mean,
      pass: pct(95) < 200,
    };

    const evidenceDir = process.env.EVIDENCE_DIR || path.join(pkgRoot, 'evidence');
    fs.mkdirSync(evidenceDir, { recursive: true });
    fs.writeFileSync(path.join(evidenceDir, 'perf_1000.json'), JSON.stringify(report, null, 2) + '\n');
    process.stdout.write(`PERF_RESULT ${JSON.stringify(report)}\n`);

    expect(report.p95_ms).toBeLessThan(200);
  });
});
