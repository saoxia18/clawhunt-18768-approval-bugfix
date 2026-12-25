import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readJson, startTargetServer, type StartedTarget } from './helpers/serverHarness';
import { readDbHeaderAndRow } from './helpers/sqliteAssert';

let srv: StartedTarget;

beforeAll(async () => {
  srv = await startTargetServer({ seedCount: 200 });
}, 120000);

afterAll(async () => {
  await srv?.stop();
});

async function checkConcurrentPair(id: number) {
  const before = await readJson(`${srv.baseUrl}/api/approvals/${id}`);
  expect(before.status).toBe(200);
  expect(before.body.version).toBe(1);
  expect(before.body.status).toBe('pending');

  const [rA, rB] = await Promise.all([
    readJson(`${srv.baseUrl}/api/approvals/${id}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approve', expected_version: 1 }),
    }),
    readJson(`${srv.baseUrl}/api/approvals/${id}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'reject', expected_version: 1 }),
    }),
  ]);

  const statusSet = new Set([rA.status, rB.status]);
  expect(statusSet).toEqual(new Set([200, 409]));

  const winner = rA.status === 200 ? rA : rB;
  const loser = rA.status === 409 ? rA : rB;
  const expectedWinnerStatus = winner.body.status;

  expect(['approved', 'rejected']).toContain(expectedWinnerStatus);
  expect(winner.body.version).toBe(2);
  expect(loser.status).toBe(409);

  expect(loser.body.current_version).toBe(2);
  const loserEntity = loser.body.approval || loser.body.entity || loser.body.item;
  expect(loserEntity, '409 response must carry the latest entity').toBeTruthy();
  expect(loserEntity.version).toBe(2);
  expect(loserEntity.status).toBe(expectedWinnerStatus);

  const { header, row } = await readDbHeaderAndRow(srv.dbPath, id);
  expect(header).toBe('SQLite format 3\0');
  expect(row).not.toBeNull();
  expect(row!.version).toBe(2);
  expect(row!.status).toBe(expectedWinnerStatus);

  const after = await readJson(`${srv.baseUrl}/api/approvals/${id}`);
  expect(after.body.version).toBe(2);
  expect(after.body.status).toBe(expectedWinnerStatus);
}

describe('AC-02 concurrent optimistic locking contract', () => {
  it('concurrent_decide_same_expected_version_returns_200_and_409_on_id_1 [AC-02-CONC-1]', async () => {
    await checkConcurrentPair(1);
  });

  it('concurrent_decide_same_expected_version_also_holds_on_id_42 [AC-02-CONC-42]', async () => {
    await checkConcurrentPair(42);
  });

  it('concurrent_decide_ten_way_storm_allows_exactly_one_winner [AC-02-CONC-STORM]', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        readJson(`${srv.baseUrl}/api/approvals/77/decide`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision: i % 2 === 0 ? 'approve' : 'reject', expected_version: 1 }),
        }),
      ),
    );
    const okCount = results.filter((r) => r.status === 200).length;
    const conflictCount = results.filter((r) => r.status === 409).length;
    expect(okCount).toBe(1);
    expect(conflictCount).toBe(9);
    const winner = results.find((r) => r.status === 200)!;
    const { row } = await readDbHeaderAndRow(srv.dbPath, 77);
    expect(row!.version).toBe(2);
    expect(row!.status).toBe(winner.body.status);
  });
});
