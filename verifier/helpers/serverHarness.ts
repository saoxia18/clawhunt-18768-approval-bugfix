import { spawn, execSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const verifierDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const pkgRoot = path.resolve(verifierDir, '..');

export function getTargetWorkspace(): string {
  return path.resolve(process.env.TARGET_WORKSPACE || path.join(pkgRoot, 'workspace'));
}

export function copyWorkspaceToTemp(sourceDir: string, label = 'ws'): string {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), `apv-${label}-`));
  const dest = path.join(tmpRoot, 'workspace');
  fs.cpSync(sourceDir, dest, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(sourceDir, src);
      if (!rel) return true;
      const top = rel.split(path.sep)[0];
      if (top === 'node_modules' || top === 'dist' || top === 'data') return false;
      if (rel.startsWith(`server${path.sep}dist`) || rel.startsWith(`server${path.sep}.dev`) || rel.startsWith(`server${path.sep}.seed`)) {
        return false;
      }
      if (top === '.git') return false;
      return true;
    },
  });
  const srcModules = path.join(sourceDir, 'node_modules');
  if (!fs.existsSync(srcModules)) {
    throw new Error(`node_modules missing in ${sourceDir}; run npm ci inside workspace first`);
  }
  fs.symlinkSync(srcModules, path.join(dest, 'node_modules'), 'dir');
  return dest;
}

export interface StartedTarget {
  baseUrl: string;
  wsUrl: string;
  dbPath: string;
  workspaceDir: string;
  stdoutLog: string;
  stop: () => Promise<void>;
}

export async function startTargetServer(options?: {
  seedCount?: number;
  sourceWorkspace?: string;
  build?: boolean;
}): Promise<StartedTarget> {
  const source = options?.sourceWorkspace || getTargetWorkspace();
  const wsDir = copyWorkspaceToTemp(source, 'run');
  if (options?.build !== false) {
    execSync('npm run build', { cwd: wsDir, stdio: 'pipe', env: { ...process.env, NODE_ENV: 'development' } });
  }
  const dbPath = path.join(wsDir, 'data', 'runtime.sqlite');
  const child: ChildProcess = spawn(process.execPath, [path.join(wsDir, 'server', 'dist', 'index.js')], {
    cwd: wsDir,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: '0',
      DB_PATH: dbPath,
      SEED_COUNT: String(options?.seedCount ?? 200),
      DECISION_LATENCY_MS: process.env.DECISION_LATENCY_MS || '80',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdoutLog = '';
  const baseUrl = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Server startup timed out. Log:\n${stdoutLog}`)), 30000);
    const onData = (chunk: Buffer) => {
      stdoutLog += chunk.toString();
      const m = /localhost:(\d+)/.exec(stdoutLog);
      if (m) {
        clearTimeout(timer);
        resolve(`http://127.0.0.1:${m[1]}`);
      }
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', (c: Buffer) => {
      stdoutLog += c.toString();
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited early with code ${code}. Log:\n${stdoutLog}`));
    });
  });

  const stop = async () => {
    if (child.exitCode === null && !child.killed) {
      child.kill('SIGTERM');
      await new Promise<void>((resolve) => {
        const t = setTimeout(() => {
          try { child.kill('SIGKILL'); } catch { /* ignore */ }
          resolve();
        }, 3000);
        child.once('exit', () => {
          clearTimeout(t);
          resolve();
        });
      });
    }
    try { fs.rmSync(path.dirname(wsDir), { recursive: true, force: true }); } catch { /* ignore */ }
  };

  return {
    baseUrl,
    wsUrl: baseUrl.replace(/^http/, 'ws') + '/ws',
    dbPath,
    workspaceDir: wsDir,
    get stdoutLog() { return stdoutLog; },
    stop,
  } as StartedTarget;
}

export async function readJson(url: string, init?: RequestInit): Promise<{ status: number; body: any }> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}
