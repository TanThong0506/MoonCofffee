import SockJS from 'sockjs-client';
import { Client } from '@stomp/stompjs';
import { resolveWsEndpoint } from './serverUrls';
import { readSessionToken } from '../modules/auth/authSession';

export function createStompClient(options) {
  const client = new Client({
    ...options,
    webSocketFactory: () => new SockJS(resolveWsEndpoint()),
    connectionTimeout: 12000,
    reconnectDelay: 5000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    beforeConnect: () => {
      const token = readSessionToken();
      client.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
    },
  });
  return client;
}

export function readStompMessage(frame) {
  try {
    return frame.body ? JSON.parse(frame.body) : null;
  } catch {
    return null;
  }
}
