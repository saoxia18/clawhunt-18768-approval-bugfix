import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const verifierDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(verifierDir, '..');

function listFiles(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.DS_Store') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, base));
    else out.push(path.relative(base, full));
  }
  return out.sort();
}

export function assertManifestIntegrity(): void {
  const manifestPath = path.join(verifierDir, 'MANIFEST.sha256');
  const lines = fs.readFileSync(manifestPath, 'utf-8').split('\n').filter((l) => l.trim().length > 0);
  const expected = new Map<string, string>();
  for (const line of lines) {
    const m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line.trim());
    if (!m) throw new Error(`Malformed manifest line: ${line}`);
    expected.set(m[2].trim(), m[1]);
  }
  const actualFiles = listFiles(verifierDir).filter((f) => f !== 'MANIFEST.sha256');
  const missing = [...expected.keys()].filter((f) => !actualFiles.includes(f));
  const extra = actualFiles.filter((f) => !expected.has(f));
  if (missing.length || extra.length) {
    throw new Error(`Verifier file set differs from MANIFEST.sha256 (missing=${missing}, extra=${extra})`);
  }
  for (const [rel, hash] of expected) {
    const actual = crypto.createHash('sha256').update(fs.readFileSync(path.join(verifierDir, rel))).digest('hex');
    if (actual !== hash) {
      throw new Error(`Verifier tamper check failed for verifier/${rel}: sha256 mismatch`);
    }
  }
}

export default function setup(): void {
  assertManifestIntegrity();
  if (!fs.existsSync(path.join(rootDir, 'TASK.md'))) {
    throw new Error('Required deliverable TASK.md is missing');
  }
}
