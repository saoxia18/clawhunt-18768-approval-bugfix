import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vdir = path.join(root, 'verifier');

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.DS_Store') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else out.push(path.relative(vdir, full));
  }
  return out.sort();
}

const manifestPath = path.join(vdir, 'MANIFEST.sha256');
const lines = fs.readFileSync(manifestPath, 'utf-8').split('\n').filter((l) => l.trim());
const expected = new Map();
for (const line of lines) {
  const m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line.trim());
  if (!m) {
    console.error(`MANIFEST_MISMATCH malformed line: ${line}`);
    process.exit(1);
  }
  expected.set(m[2], m[1]);
}
const actual = walk(vdir).filter((f) => f !== 'MANIFEST.sha256');
const missing = [...expected.keys()].filter((f) => !actual.includes(f));
const extra = actual.filter((f) => !expected.has(f));
const badHash = [];
for (const [rel, hash] of expected) {
  const p = path.join(vdir, rel);
  if (!fs.existsSync(p)) continue;
  const h = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  if (h !== hash) badHash.push(rel);
}

if (missing.length || extra.length || badHash.length) {
  console.error(`MANIFEST_MISMATCH missing=${JSON.stringify(missing)} extra=${JSON.stringify(extra)} hash_mismatch=${JSON.stringify(badHash)}`);
  process.exit(1);
}
console.log(`MANIFEST_OK ${expected.size} files verified`);
