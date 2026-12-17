import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'node:http';
import type { IncomingMessage } from 'node:http';

interface AuthenticatedSocket extends WebSocket {
  userId?: number;
  role?: string;
  isAlive?: boolean;
}

export type TokenVerifier = (token: string) => { userId: number; role: string } | null;

class NotificationHub {
  private wss: WebSocketServer | null = null;
  private userSockets = new Map<number, Set<AuthenticatedSocket>>();

  init(httpServer: Server, verifyToken: TokenVerifier): void {
    this.wss = new WebSocketServer({ server: httpServer, path: '/ws' });

    this.wss.on('connection', (ws: AuthenticatedSocket, req: IncomingMessage) => {
      try {
        const url = new URL(req.url || '/', 'http://localhost');
        const token = url.searchParams.get('token') || '';
        const session = verifyToken(token);
        if (!session) {
          ws.close(1008, 'Unauthorized');
          return;
        }

        ws.userId = session.userId;
        ws.role = session.role;
        ws.isAlive = true;

        let set = this.userSockets.get(session.userId);
        if (!set) {
          set = new Set<AuthenticatedSocket>();
          this.userSockets.set(session.userId, set);
        }
        set.add(ws);

        ws.send(JSON.stringify({ event: 'ws:connected', userId: session.userId }));

        ws.on('pong', () => {
          ws.isAlive = true;
        });

        ws.on('close', () => {
          if (ws.userId !== undefined) {
            const currentSet = this.userSockets.get(ws.userId);
            if (currentSet) {
              currentSet.delete(ws);
              if (currentSet.size === 0) {
                this.userSockets.delete(ws.userId);
              }
            }
          }
        });
      } catch {
        ws.close(1008, 'Invalid connection');
      }
    });

    const interval = setInterval(() => {
      if (!this.wss) return;
      for (const client of this.wss.clients) {
        const sock = client as AuthenticatedSocket;
        if (sock.isAlive === false) {
          sock.terminate();
          continue;
        }
        sock.isAlive = false;
        sock.ping();
      }
    }, 30000);

    this.wss.on('close', () => clearInterval(interval));
  }

  pushToUser(userId: number, event: string, payload: unknown): void {
    const sockets = this.userSockets.get(userId);
    if (!sockets || sockets.size === 0) return;

    const message = JSON.stringify({ event, payload });
    for (const sock of sockets) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(message);
      }
    }
  }

  pushToAdmins(event: string, payload: unknown): void {
    if (!this.wss) return;
    const message = JSON.stringify({ event, payload });
    for (const client of this.wss.clients) {
      const sock = client as AuthenticatedSocket;
      if (sock.role === 'ADMIN' && sock.readyState === WebSocket.OPEN) {
        sock.send(message);
      }
    }
  }
}

export const notificationHub = new NotificationHub();
