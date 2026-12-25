import fs from 'node:fs';
import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';

const require = createRequire(import.meta.url);

export interface DbRow {
  id: number;
  status: string;
  version: number;
}

export async function readDbHeaderAndRow(dbPath: string, id: number): Promise<{ header: string; row: DbRow | null }> {
  const bytes = fs.readFileSync(dbPath);
  const header = bytes.subarray(0, 16).toString('latin1');
  const SQL = await initSqlJs({ locateFile: (file: string) => require.resolve(`sql.js/dist/${file}`) });
  const db = new SQL.Database(bytes);
  try {
    const stmt = db.prepare('SELECT id, status, version FROM approvals WHERE id = ?');
    stmt.bind([id]);
    let row: DbRow | null = null;
    if (stmt.step()) row = stmt.getAsObject() as unknown as DbRow;
    stmt.free();
    return { header, row };
  } finally {
    db.close();
  }
}
