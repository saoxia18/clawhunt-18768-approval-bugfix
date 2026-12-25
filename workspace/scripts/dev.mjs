import { build } from 'esbuild';
import { createServer as createViteServer } from 'vite';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const outFile = path.join(root, 'server', '.dev', 'server.mjs');
fs.mkdirSync(path.dirname(outFile), { recursive: true });

await build({
  entryPoints: [path.join(root, 'server', 'src', 'index.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: outFile,
  external: ['sql.js', 'express', 'ws'],
});

const vite = await createViteServer({
  root,
  configFile: path.join(root, 'vite.config.ts'),
  server: { middlewareMode: true, hmr: true },
  appType: 'custom',
});

const mod = await import(pathToFileURL(outFile).href);
const running = await mod.startServer({
  port: Number(process.env.PORT || 3000),
  vite: { middlewares: vite.middlewares, transformIndexHtml: vite.transformIndexHtml.bind(vite) },
});
process.stdout.write(`Dev server (API + Web + WS) listening on http://localhost:${running.port}\n`);

async function shutdown() {
  await running.close();
  await vite.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
