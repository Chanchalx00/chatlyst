import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';

const WS_URL = import.meta.env.VITE_WS_URL || '/ws';

let client = null;
let heartbeatTimer = null;

export function connectSocket({ token, onPresence, onConnect, onDisconnect }) {
  disconnectSocket();

  client = new Client({
    webSocketFactory: () => new SockJS(WS_URL),
    connectHeaders: {
      Authorization: `Bearer ${token}`,
    },
    reconnectDelay: 3000,
    heartbeatIncoming: 15000,
    heartbeatOutgoing: 15000,
    onConnect: () => {
      if (onPresence) {
        client.subscribe('/topic/presence', (frame) => {
          try {
            onPresence(JSON.parse(frame.body));
          } catch {
            // ignore malformed payload
          }
        });
      }

      if (heartbeatTimer) clearInterval(heartbeatTimer);
      heartbeatTimer = setInterval(() => {
        if (client?.connected) {
          client.publish({ destination: '/app/presence.heartbeat', body: '{}' });
        }
      }, 30000);

      onConnect?.(client);
    },
    onWebSocketClose: () => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      onDisconnect?.();
    },
  });

  client.activate();
  return client;
}

export function getStompClient() {
  return client;
}

export function disconnectSocket() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (client) {
    client.deactivate();
    client = null;
  }
}
