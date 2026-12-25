import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { SqliteStore } from './db/database.js';
import { ApprovalRepository } from './repositories/approvalRepository.js';
import { ApprovalService } from './services/approvalService.js';
import { buildApprovalRouter } from './routes/approvalRoutes.js';
import { WsHub } from './ws/hub.js';
import { HttpError } from './types.js';

export interface RunningServer {
  port: number;
  server: http.Server;
  close: () => Promise<void>;
}

interface ViteLike {
  middlewares: express.RequestHandler;
  transformIndexHtml: (url: string, html: string) => Promise<string>;
}

export async function startServer(options?: {
  port?: number;
  dbPath?: string;
  seedCount?: number;
  vite?: ViteLike;
}): Promise<RunningServer> {
  const workspaceRoot = process.cwd();
  const dbPath = options?.dbPath || process.env.DB_PATH || path.join(workspaceRoot, 'data', 'approvals.sqlite');
  const seedCount = options?.seedCount ?? Number(process.env.SEED_COUNT || 200);
  const store = await SqliteStore.open(dbPath);
  if (store.count() === 0) {
    store.seed(seedCount);
  }

  const app = express();
  app.use(express.json());

  let hub: WsHub | null = null;
  const service = new ApprovalService(new ApprovalRepository(store), (item) => hub?.broadcastApproval(item));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/approvals', buildApprovalRouter(service));

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message, ...(err.details || {}) });
      return;
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'internal error' });
  });

  if (options?.vite) {
    app.use(options.vite.middlewares);
    app.use('*', async (req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) {
        next();
        return;
      }
      try {
        const template = fs.readFileSync(path.join(workspaceRoot, 'index.html'), 'utf-8');
        const html = await options.vite!.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distDir = path.join(workspaceRoot, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ error: 'not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  hub = new WsHub(server);

  const port = options?.port ?? Number(process.env.PORT || 3000);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => resolve());
  });
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;

  return {
    port: actualPort,
    server,
    close: async () => {
      hub?.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

const invokedAsScript = (() => {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(fileURLToPath(import.meta.url)) === fs.realpathSync(path.resolve(process.argv[1]));
  } catch {
    return import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
  }
})();

if (invokedAsScript) {
  startServer()
    .then((running) => {
      process.stdout.write(`Server listening on http://localhost:${running.port}\n`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
