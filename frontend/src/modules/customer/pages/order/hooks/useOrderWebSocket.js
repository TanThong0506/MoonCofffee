import { useRef, useEffect } from 'react';
import { createStompClient } from '../../../../../api/stompClient';

export const useOrderWebSocket = ({topic,topics,onMessage,onConnectionChange}) => {
  const topicKey = topics?.join('|') ?? topic;
  const latest = useRef({onMessage,onConnectionChange});
  latest.current = {onMessage,onConnectionChange};
  useEffect(() => {
    if (!topicKey) return;
    let active = true;
    const connected = value => { if (active) latest.current.onConnectionChange?.(value); };
    const client = createStompClient({
      onConnect: () => {
        if (!active) return;
        for (const destination of topicKey.split('|')) {
          client.subscribe(destination, frame => { if (active) latest.current.onMessage?.(frame); });
        }
        connected(true);
      },
      onDisconnect: () => connected(false),
      onStompError: () => connected(false),
      onWebSocketError: () => connected(false),
      onWebSocketClose: () => connected(false),
    });
    client.activate();
    return () => { active=false; latest.current.onConnectionChange?.(false); void client.deactivate(); };
  }, [topicKey]);
};
