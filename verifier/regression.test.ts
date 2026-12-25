import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readJson, startTargetServer, type StartedTarget } from './helpers/serverHarness';
import { readDbHeaderAndRow } from './helpers/sqliteAssert';

const here = path.dirname(fileURLToPath(import.meta.url));
const snapshot = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'contract_snapshot.json'), 'utf-8'));

let srv: StartedTarget;

beforeAll(async () => {
  srv = await startTargetServer({ seedCount: 200 });
}, 120000);

afterAll(async () => {
  await srv?.stop();
});

describe('AC-05 Regression and business validation', () => {
  it('pagination_contract_matches_snapshot_page1_and_page2 [AC-05-REG-PAGE]', async () => {
    const p1 = await readJson(`${srv.baseUrl}/api/approvals?page=1&pageSize=20`);
    expect(p1.status).toBe(200);
    expect(p1.body.page).toBe(1);
    expect(p1.body.pageSize).toBe(20);
    expect(p1.body.total).toBe(snapshot.total);
    expect(p1.body.items.length).toBe(20);
    for (const item of p1.body.items) {
      expect(Object.keys(item).sort()).toEqual([...snapshot.item_keys].sort());
      expect(item.version).toBe(1);
      expect(item.status).toBe('pending');
    }
    for (let i = 0; i < snapshot.first_three_items.length; i++) {
      expect(p1.body.items[i]).toEqual(snapshot.first_three_items[i]);
    }

    const p2 = await readJson(`${srv.baseUrl}/api/approvals?page=2&pageSize=20`);
    expect(p2.status).toBe(200);
    expect(p2.body.items.length).toBe(20);
    expect(p2.body.total).toBe(snapshot.total);
    expect(p2.body.items[0].id).toBe(21);
  });

  it('serial_single_user_approve_and_reject_and_duplicate_replay_protection [AC-05-API-SINGLE]', async () => {
    const approve = await readJson(`${srv.baseUrl}/api/approvals/10/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approve', expected_version: 1 }),
    });
    expect(approve.status).toBe(200);
    expect(approve.body.status).toBe('approved');
    expect(approve.body.version).toBe(2);

    const replay = await readJson(`${srv.baseUrl}/api/approvals/10/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approve', expected_version: 1 }),
    });
    expect(replay.status).toBe(409);
    const afterReplay = await readDbHeaderAndRow(srv.dbPath, 10);
    expect(afterReplay.row!.version).toBe(2);
    expect(afterReplay.row!.status).toBe('approved');

    const reject = await readJson(`${srv.baseUrl}/api/approvals/11/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'reject', expected_version: 1 }),
    });
    expect(reject.status).toBe(200);
    expect(reject.body.status).toBe('rejected');
    expect(reject.body.version).toBe(2);

    const ifMatch = await readJson(`${srv.baseUrl}/api/approvals/12/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'If-Match': '1' },
      body: JSON.stringify({ decision: 'approve' }),
    });
    expect(ifMatch.status).toBe(200);
    expect(ifMatch.body.version).toBe(2);
  });

  it('invalid_decisions_and_missing_or_bad_version_return_400_without_mutation [AC-05-VALID]', async () => {
    const badPayloads = [
      { decision: 'maybe', expected_version: 1 },
      { decision: 123, expected_version: 1 },
      { decision: 'approve' },
      { decision: 'approve', expected_version: 0 },
      { decision: 'approve', expected_version: -1 },
      { decision: 'approve', expected_version: 'abc' },
    ];
    for (const body of badPayloads) {
      const res = await readJson(`${srv.baseUrl}/api/approvals/20/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      expect(res.status, `payload ${JSON.stringify(body)} must return 400`).toBe(400);
    }
    const { row } = await readDbHeaderAndRow(srv.dbPath, 20);
    expect(row!.version).toBe(1);
    expect(row!.status).toBe('pending');

    const missing = await readJson(`${srv.baseUrl}/api/approvals/999999`);
    expect(missing.status).toBe(404);
    const missingDecide = await readJson(`${srv.baseUrl}/api/approvals/999999/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approve', expected_version: 1 }),
    });
    expect(missingDecide.status).toBe(404);
  });
});
