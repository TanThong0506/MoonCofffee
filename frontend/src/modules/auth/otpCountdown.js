import { useEffect, useState } from 'react';

export function readOtpDeadline(delivery) {
  return Number.isFinite(delivery?.expiresInMs) ? Date.now() + delivery.expiresInMs : null;
}

export function useOtpSeconds(deadline) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (deadline == null) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline) clearInterval(timer);
    };
    const timer = setInterval(tick, 250);
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline]);

  return deadline == null ? null : Math.max(0, Math.ceil((deadline - Math.max(now, Date.now())) / 1000));
}
