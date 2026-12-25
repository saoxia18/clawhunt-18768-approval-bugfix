import type { Approval, ApprovalPage, ApprovalStatus } from '../types.js';
import { SqliteStore } from '../db/database.js';

export class ApprovalRepository {
  constructor(private readonly store: SqliteStore) {}

  list(page: number, pageSize: number): ApprovalPage {
    const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
    const safeSize = Number.isFinite(pageSize) && pageSize >= 1 ? Math.min(Math.floor(pageSize), 200) : 20;
    const totalRes = this.store.db.exec('SELECT COUNT(*) AS c FROM approvals');
    const total = Number(totalRes[0]?.values[0]?.[0] ?? 0);
    const stmt = this.store.db.prepare(
      'SELECT id, title, requester, amount, status, version, updated_at FROM approvals ORDER BY id ASC LIMIT ? OFFSET ?',
    );
    stmt.bind([safeSize, (safePage - 1) * safeSize]);
    const items: Approval[] = [];
    while (stmt.step()) {
      items.push(stmt.getAsObject() as unknown as Approval);
    }
    stmt.free();
    return { items, total, page: safePage, pageSize: safeSize };
  }

  findById(id: number): Approval | null {
    const stmt = this.store.db.prepare(
      'SELECT id, title, requester, amount, status, version, updated_at FROM approvals WHERE id = ?',
    );
    stmt.bind([id]);
    let row: Approval | null = null;
    if (stmt.step()) {
      row = stmt.getAsObject() as unknown as Approval;
    }
    stmt.free();
    return row;
  }

  updateUnconditional(id: number, status: ApprovalStatus): Approval | null {
    const ts = new Date().toISOString();
    this.store.db.run('UPDATE approvals SET status = ?, version = version + 1, updated_at = ? WHERE id = ?', [
      status,
      ts,
      id,
    ]);
    const changes = this.store.db.getRowsModified();
    if (changes === 0) return null;
    this.store.persist();
    return this.findById(id);
  }
}
