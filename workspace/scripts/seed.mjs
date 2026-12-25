import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'server', '.seed', 'seed-runner.mjs');

fs.mkdirSync(path.dirname(outFile), { recursive: true });
await build({
  stdin: {
    contents: `
      import { SqliteStore } from './server/src/db/database.ts';
      export async function run() {
        const dbPath = process.env.DB_PATH || './data/approvals.sqlite';
        const count = Number(process.env.SEED_COUNT || 200);
        const store = await SqliteStore.open(dbPath);
        store.seed(count);
        process.stdout.write('Seeded ' + store.count() + ' approvals into ' + store.filePath + '\\n');
      }
    `,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: outFile,
  external: ['sql.js', 'express', 'ws'],
});

const mod = await import(pathToFileURL(outFile).href);
await mod.run();
