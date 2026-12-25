import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Browser, Page } from 'playwright-core';
import { launchBrowser } from './helpers/browser';
import { pkgRoot, readJson, startTargetServer, type StartedTarget } from './helpers/serverHarness';
import { readDbHeaderAndRow } from './helpers/sqliteAssert';

let srv: StartedTarget;
let browser: Browser;

beforeAll(async () => {
  srv = await startTargetServer({ seedCount: 200 });
  browser = await launchBrowser();
}, 120000);

afterAll(async () => {
  await browser?.close();
  await srv?.stop();
});

async function assertPageMatchesServer(page: Page, id: number, expectedStatus: string, expectedVersion: number) {
  const badge = (await page.locator(`[data-testid="approval-card-${id}"] [data-testid="status-badge"]`).textContent())?.trim();
  const storeItem = await page.evaluate((itemId) => {
    const found = window.__approvalsStore?.getState().items.find((it: any) => it.id === itemId);
    return found ? { status: found.status, version: found.version } : null;
  }, id);
  expect(badge).toBe(expectedStatus);
  expect(storeItem).not.toBeNull();
  expect(storeItem!.status).toBe(expectedStatus);
  expect(storeItem!.version).toBe(expectedVersion);
}

describe('AC-04 UI conflict rollback consistency', () => {
  it('two_tabs_simultaneous_decision_loser_receives_409_and_ui_badge_matches_server [AC-04-UI-2TAB]', async () => {
    const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const p1 = await ctx1.newPage();
    const p2 = await ctx2.newPage();
    await p1.routeWebSocket(/\/ws$/, (ws) => ws.onMessage(() => undefined));
    await p2.routeWebSocket(/\/ws$/, (ws) => ws.onMessage(() => undefined));

    await p1.goto(srv.baseUrl, { waitUntil: 'networkidle' });
    await p2.goto(srv.baseUrl, { waitUntil: 'networkidle' });
    await p1.locator('[data-testid="approval-card-1"]').waitFor();
    await p2.locator('[data-testid="approval-card-1"]').waitFor();

    const respPromise1 = p1.waitForResponse((r) => r.url().includes('/api/approvals/1/decide'), { timeout: 10000 });
    const respPromise2 = p2.waitForResponse((r) => r.url().includes('/api/approvals/1/decide'), { timeout: 10000 });

    await Promise.all([
      p1.locator('[data-testid="approval-card-1"] [data-testid="approve-btn"]').click(),
      p2.locator('[data-testid="approval-card-1"] [data-testid="reject-btn"]').click(),
    ]);
    const [res1, res2] = await Promise.all([respPromise1, respPromise2]);
    expect(new Set([res1.status(), res2.status()])).toEqual(new Set([200, 409]));

    await p1.waitForTimeout(400);
    const serverItem = (await readJson(`${srv.baseUrl}/api/approvals/1`)).body;
    const { row } = await readDbHeaderAndRow(srv.dbPath, 1);
    expect(serverItem.version).toBe(2);
    expect(row!.version).toBe(2);
    expect(row!.status).toBe(serverItem.status);

    await assertPageMatchesServer(p1, 1, serverItem.status, 2);
    await assertPageMatchesServer(p2, 1, serverItem.status, 2);

    const evidenceDir = process.env.EVIDENCE_DIR || path.join(pkgRoot, 'evidence');
    fs.mkdirSync(evidenceDir, { recursive: true });
    const loserPage = res1.status() === 409 ? p1 : p2;
    await loserPage.screenshot({ path: path.join(evidenceDir, 'ui_conflict_loser_consistent.png'), fullPage: true });
    await ctx1.close();
    await ctx2.close();
  });

  it('two_tabs_with_live_websocket_converge_to_database_state [AC-04-UI-LIVE-WS]', async () => {
    const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const p1 = await ctx1.newPage();
    const p2 = await ctx2.newPage();
    await p1.goto(srv.baseUrl, { waitUntil: 'networkidle' });
    await p2.goto(srv.baseUrl, { waitUntil: 'networkidle' });
    await p1.locator('[data-testid="approval-card-8"]').waitFor();
    await p2.locator('[data-testid="approval-card-8"]').waitFor();

    await Promise.all([
      p1.locator('[data-testid="approval-card-8"] [data-testid="approve-btn"]').click(),
      p2.locator('[data-testid="approval-card-8"] [data-testid="reject-btn"]').click(),
    ]);
    await p1.waitForTimeout(800);

    const serverItem = (await readJson(`${srv.baseUrl}/api/approvals/8`)).body;
    expect(serverItem.version).toBe(2);
    await assertPageMatchesServer(p1, 8, serverItem.status, 2);
    await assertPageMatchesServer(p2, 8, serverItem.status, 2);
    await ctx1.close();
    await ctx2.close();
  });

  it('single_user_approve_and_reject_ui_flow_and_pagination [AC-05-UI-SINGLE]', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    await p.goto(srv.baseUrl, { waitUntil: 'networkidle' });
    await p.locator('[data-testid="approval-card-6"]').waitFor();
    await p.locator('[data-testid="approval-card-6"] [data-testid="approve-btn"]').click();
    await p.waitForFunction(
      () => {
        const badge = document.querySelector('[data-testid="approval-card-6"] [data-testid="status-badge"]')?.textContent?.trim();
        const item = window.__approvalsStore?.getState().items.find((it) => it.id === 6);
        return badge === 'approved' && item?.version === 2;
      },
      undefined,
      { timeout: 8000 },
    );
    await assertPageMatchesServer(p, 6, 'approved', 2);

    await p.locator('[data-testid="next-page"]').click();
    await p.waitForFunction(() => window.__approvalsStore?.getState().page === 2, undefined, { timeout: 5000 });
    const pageInfo = (await p.locator('[data-testid="page-info"]').textContent())?.trim();
    expect(pageInfo).toContain('Page 2');
    expect(pageInfo).toContain('total 200');
    await ctx.close();
  });
});
