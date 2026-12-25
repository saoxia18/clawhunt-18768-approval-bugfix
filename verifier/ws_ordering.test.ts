import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Browser, Page, WebSocketRoute } from 'playwright-core';
import { launchBrowser } from './helpers/browser';
import { readJson, startTargetServer, type StartedTarget } from './helpers/serverHarness';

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

async function openMockedWsPage(targetId: number): Promise<{ page: Page; sockets: WebSocketRoute[] }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const sockets: WebSocketRoute[] = [];
  await page.routeWebSocket(/\/ws$/, (ws) => {
    sockets.push(ws);
    ws.onMessage(() => undefined);
  });
  await page.goto(srv.baseUrl, { waitUntil: 'domcontentloaded' });
  await page.locator(`[data-testid="approval-card-${targetId}"]`).waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForFunction(
    (id) => Boolean(window.__approvalsStore?.getState().items.find((it) => it.id === id)),
    targetId,
    { timeout: 10000 },
  );
  await page.waitForTimeout(200);
  return { page, sockets };
}

function makeEvent(id: number, base: any, version: number, status: string) {
  return JSON.stringify({
    type: 'approval.updated',
    version,
    approval: {
      ...base,
      id,
      status,
      version,
      updated_at: new Date(Date.UTC(2026, 0, 1) + version * 60000).toISOString(),
    },
  });
}

async function getStoreItem(page: Page, id: number) {
  return page.evaluate((itemId) => {
    const items = window.__approvalsStore?.getState().items || [];
    const found = items.find((it: any) => it.id === itemId);
    return found ? { version: found.version, status: found.status } : null;
  }, id);
}

describe('AC-03 WebSocket stale event protection', () => {
  it('stale_ws_event_overwrites_newer_state [AC-03-WS-ORDER]', async () => {
    const { page, sockets } = await openMockedWsPage(1);
    expect(sockets.length).toBeGreaterThan(0);
    const ws = sockets[sockets.length - 1];
    const base = (await readJson(`${srv.baseUrl}/api/approvals/1`)).body;

    ws.send(makeEvent(1, base, 4, 'approved'));
    await page.waitForFunction(
      () => document.querySelector('[data-testid="approval-card-1"] [data-testid="status-badge"]')?.textContent?.trim() === 'approved',
      undefined,
      { timeout: 5000 },
    );

    await page.waitForTimeout(20);
    ws.send(makeEvent(1, base, 3, 'pending'));
    await page.waitForTimeout(150);

    const badgeText = (await page.locator('[data-testid="approval-card-1"] [data-testid="status-badge"]').textContent())?.trim();
    const storeItem = await getStoreItem(page, 1);
    expect(badgeText).toBe('approved');
    expect(storeItem).not.toBeNull();
    expect(storeItem!.version).toBe(4);
    expect(storeItem!.status).toBe('approved');
    await page.context().close();
  });

  it('stale_ws_event_ignored_for_non_first_card_too [AC-03-WS-ORDER-2]', async () => {
    const { page, sockets } = await openMockedWsPage(2);
    const ws = sockets[sockets.length - 1];
    const base = (await readJson(`${srv.baseUrl}/api/approvals/2`)).body;

    ws.send(makeEvent(2, base, 5, 'rejected'));
    await page.waitForFunction(
      () => document.querySelector('[data-testid="approval-card-2"] [data-testid="status-badge"]')?.textContent?.trim() === 'rejected',
      undefined,
      { timeout: 5000 },
    );
    await page.waitForTimeout(20);
    ws.send(makeEvent(2, base, 2, 'pending'));
    await page.waitForTimeout(150);

    const badgeText = (await page.locator('[data-testid="approval-card-2"] [data-testid="status-badge"]').textContent())?.trim();
    const storeItem = await getStoreItem(page, 2);
    expect(badgeText).toBe('rejected');
    expect(storeItem!.version).toBe(5);
    await page.context().close();
  });

  it('real_server_websocket_broadcast_updates_another_open_tab [AC-03-WS-LIVE]', async () => {
    const ctx1 = await browser.newContext();
    const ctx2 = await browser.newContext();
    const p1 = await ctx1.newPage();
    const p2 = await ctx2.newPage();
    await p1.goto(srv.baseUrl, { waitUntil: 'networkidle' });
    await p2.goto(srv.baseUrl, { waitUntil: 'networkidle' });
    await p1.locator('[data-testid="approval-card-3"]').waitFor();
    await p2.locator('[data-testid="approval-card-3"]').waitFor();
    await p1.waitForFunction(() => window.__approvalsStore?.getState().connected === true);

    const res = await readJson(`${srv.baseUrl}/api/approvals/3/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approve', expected_version: 1 }),
    });
    expect(res.status).toBe(200);

    await p2.waitForFunction(
      () => document.querySelector('[data-testid="approval-card-3"] [data-testid="status-badge"]')?.textContent?.trim() === 'approved',
      undefined,
      { timeout: 5000 },
    );
    await ctx1.close();
    await ctx2.close();
  });
});
