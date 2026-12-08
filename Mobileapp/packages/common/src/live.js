import { useEffect, useRef, useState } from 'react';
import { Client } from '@stomp/stompjs';
import { apiBase } from './settings.js';

export function useLiveEvents(topics, token, receive) {
  const handler = useRef(receive);
  handler.current = receive;
  const destinations = topics.filter(Boolean).join(' ');
  const [connectedTopics, setConnectedTopics] = useState('');
  useEffect(() => {
    if (!destinations || !apiBase) return;
    const endpoint = new URL(apiBase);
    endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:';
    endpoint.pathname = endpoint.pathname.replace(/\/api\/v1\/?$/, '') + '/ws/websocket';
    const client = new Client({
      brokerURL: endpoint.href,
      connectHeaders: token ? { Authorization: 'Bearer ' + token } : {},
      reconnectDelay: 5000,
      connectionTimeout: 8000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      // React Native sends binary WebSocket frames reliably with STOMP's NULL terminator.
      forceBinaryWSFrames: true,
      appendMissingNULLonIncoming: true,
      onConnect: () => {
        setConnectedTopics(destinations);
        for (const destination of destinations.split(' ')) client.subscribe(destination, ({ body }) => {
          let event;
          try { event = JSON.parse(body); } catch { return; }
          handler.current(event, destination);
        });
      },
      onWebSocketClose: () => setConnectedTopics((current) => current === destinations ? '' : current),
    });
    client.activate();
    return () => {
      client.onConnect = () => {};
      client.onWebSocketClose = () => {};
      void client.deactivate();
    };
  }, [destinations, token]);
  return Boolean(destinations && connectedTopics === destinations);
}
