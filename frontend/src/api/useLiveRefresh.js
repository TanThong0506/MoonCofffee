import { useEffect, useRef } from 'react';

export function useLiveRefresh(refresh, { enabled = true, intervalMs } = {}) {
  const latest = useRef(refresh);
  latest.current = refresh;

  useEffect(() => {
    if (!enabled) return;
    const sync = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void latest.current();
    };
    const events = ['online', 'focus', 'pageshow'];
    events.forEach((event) => window.addEventListener(event, sync));
    document.addEventListener('visibilitychange', sync);
    const timer = intervalMs ? window.setInterval(sync, intervalMs) : undefined;
    return () => {
      events.forEach((event) => window.removeEventListener(event, sync));
      document.removeEventListener('visibilitychange', sync);
      window.clearInterval(timer);
    };
  }, [enabled, intervalMs]);
}
