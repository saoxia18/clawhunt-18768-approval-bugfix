import type { Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import type { Approval } from '../types.js';

export class WsHub {
  public readonly wss: WebSocketServer;

  constructor(server: Server) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (socket) => {
      socket.send(JSON.stringify({ type: 'hello', version: 1 }));
    });
  }

  broadcastApproval(approval: Approval): void {
    const payload = JSON.stringify({
      type: 'approval.updated',
      approval,
      version: approval.version,
    });
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }

  close(): void {
    for (const client of this.wss.clients) {
      client.terminate();
    }
    this.wss.close();
  }
}
