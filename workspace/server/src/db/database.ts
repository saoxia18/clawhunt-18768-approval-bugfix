import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';

const require = createRequire(import.meta.url);

export class SqliteStore {
  public db: SqlJsDatabase;
  public readonly filePath: string;
  private readonly SQL: Awaited<ReturnType<typeof initSqlJs>>;

  private constructor(SQL: Awaited<ReturnType<typeof initSqlJs>>, filePath: string, data?: Buffer) {
    this.SQL = SQL;
    this.filePath = filePath;
    this.db = data ? new SQL.Database(data) : new SQL.Database();
    this.migrate();
  }

  static async open(filePath: string): Promise<SqliteStore> {
    const resolved = path.resolve(filePath);
    const SQL = await initSqlJs({
      locateFile: (file: string) => require.resolve(`sql.js/dist/${file}`),
    });
    const exists = fs.existsSync(resolved) && fs.statSync(resolved).size > 0;
    const data = exists ? fs.readFileSync(resolved) : undefined;
    const store = new SqliteStore(SQL, resolved, data);
    store.persist();
    return store;
  }

  private migrate(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS approvals (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        requester TEXT NOT NULL,
        amount REAL NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected')),
        version INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_approvals_id_version ON approvals(id, version);
    `);
  }

  persist(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const bytes = this.db.export();
    fs.writeFileSync(this.filePath, Buffer.from(bytes));
  }

  count(): number {
    const res = this.db.exec('SELECT COUNT(*) AS c FROM approvals');
    return Number(res[0]?.values[0]?.[0] ?? 0);
  }

  seed(count: number): void {
    const baseTime = Date.UTC(2026, 0, 1, 8, 0, 0);
    const requesters = ['alice', 'bruno', 'carol', 'dmitri', 'elena', 'farid', 'grace', 'hugo'];
    this.db.run('BEGIN');
    try {
      for (let i = 1; i <= count; i++) {
        const requester = requesters[(i * 7) % requesters.length];
        const title = `Purchase approval #${i} - Q1 batch`;
        const amount = ((i * 137) % 9000) + 100;
        const ts = new Date(baseTime + i * 1000).toISOString();
        this.db.run(
          'INSERT OR REPLACE INTO approvals (id, title, requester, amount, status, version, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
          [i, title, requester, amount, 'pending', ts],
        );
      }
      this.db.run('COMMIT');
    } catch (err) {
      this.db.run('ROLLBACK');
      throw err;
    }
    this.persist();
  }
}
