import type http from 'http';
import { WebSocketServer, WebSocket } from 'ws';

export type ClinicalWsEventType =
  | 'CONNECTED'
  | 'PONG'
  | 'PATIENT_CREATED'
  | 'PATIENT_UPDATED'
  | 'QUEUE_CHECKIN'
  | 'QUEUE_UPDATED'
  | 'VITALS_RECORDED'
  | 'CONSULTATION_UPDATED'
  | 'CONSULTATION_COMPLETED'
  | 'BILLING_UPDATED'
  | 'PAYMENT_RECORDED'
  | 'APPOINTMENT_UPDATED'
  | 'PHARMACY_UPDATED'
  | 'PHARMACY_REQUEST_UPDATED';

interface AliveWebSocket extends WebSocket {
  isAlive?: boolean;
}

let wss: WebSocketServer | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;

export function initWebSocketServer(server: http.Server): WebSocketServer {
  if (wss) return wss;

  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket: AliveWebSocket) => {
    socket.isAlive = true;

    socket.on('pong', () => {
      socket.isAlive = true;
    });

    socket.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === 'PING' && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'PONG', timestamp: Date.now() }));
        }
      } catch {
        // Ignore non-JSON frames
      }
    });

    socket.on('error', () => {
      // Prevent unhandled socket errors from crashing process
    });

    if (socket.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({
          type: 'CONNECTED',
          payload: { clients: getConnectedClientCount() },
          timestamp: Date.now(),
        })
      );
    }
  });

  // 25s heartbeat to prune dead/half-open connections cleanly
  heartbeatTimer = setInterval(() => {
    if (!wss) return;
    wss.clients.forEach((client) => {
      const ws = client as AliveWebSocket;
      if (ws.isAlive === false) {
        ws.terminate();
        return;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {
        ws.terminate();
      }
    });
  }, 25_000);

  wss.on('close', () => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  });

  console.log('[WebSocket] ⚡ MedFlow Realtime Hub listening on ws://.../ws');
  return wss;
}

export function broadcastEvent(type: ClinicalWsEventType, payload: Record<string, any> = {}): number {
  if (!wss) return 0;
  const frame = JSON.stringify({
    type,
    payload,
    timestamp: Date.now(),
  });

  let delivered = 0;
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      try {
        client.send(frame);
        delivered += 1;
      } catch {
        // Ignore broken pipe on individual client
      }
    }
  });
  return delivered;
}

export function getConnectedClientCount(): number {
  if (!wss) return 0;
  let open = 0;
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) open += 1;
  });
  return open;
}

export function getWsStats() {
  return {
    enabled: Boolean(wss),
    path: '/ws',
    clients: getConnectedClientCount(),
  };
}
