import { getApiErrorMessage } from '../../../../../api/apiErrors';
import { useCallback, useEffect, useRef, useState } from 'react';
import { WifiOff } from 'lucide-react';
import axiosClient from '../../../../../api/axiosClient';
import publicOrderApi from '../../../../../api/public/publicOrderApi';
import { useLiveRefresh } from '../../../../../api/useLiveRefresh';
import LoadingState from '../../../../../components/LoadingState';
import { useOrderWebSocket } from '../hooks/useOrderWebSocket';

const networkRequired = (error) =>
  error?.response?.status === 403 && error.response.data?.code === 'STORE_NETWORK_REQUIRED';

export default function OrderStoreGate({ title, children }) {
  const [status, setStatus] = useState('checking');
  const [blockMessage, setBlockMessage] = useState('');
  const pending = useRef(null);

  const checkAccess = useCallback(async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    try {
      const access = await publicOrderApi.checkStoreAccess(controller.signal);
      if (!controller.signal.aborted) setStatus(access?.allowed === true ? 'allowed' : 'unavailable');
    } catch (error) {
      if (!controller.signal.aborted) {
        if (networkRequired(error)) setBlockMessage(getApiErrorMessage(error));
        setStatus(networkRequired(error) ? 'outside' : 'unavailable');
      }
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, []);

  useEffect(() => {
    const cancelCheck = () => {
      pending.current?.abort();
      pending.current = null;
    };
    const handleOffline = () => {
      cancelCheck();
      setStatus('unavailable');
    };
    const interceptor = axiosClient.interceptors.response.use(undefined, (error) => {
      if (networkRequired(error)) {
        cancelCheck();
        setBlockMessage(getApiErrorMessage(error));
        setStatus('outside');
      }
      return Promise.reject(error);
    });
    window.addEventListener('offline', handleOffline);
    const initialCheck = window.setTimeout(checkAccess, 0);
    return () => {
      axiosClient.interceptors.response.eject(interceptor);
      window.removeEventListener('offline', handleOffline);
      window.clearTimeout(initialCheck);
      cancelCheck();
    };
  }, [checkAccess]);

  useLiveRefresh(checkAccess, { intervalMs: 15000 });
  useOrderWebSocket({
    topic: '/topic/store-network',
    onMessage: () => void checkAccess(),
    onConnectionChange: (connected) => { if (connected) void checkAccess(); },
  });

  if (status === 'allowed') return children;

  return (
    <div className="coffee-customer-page">
      <div className="coffee-customer-frame">
        <header className="coffee-customer-page-header">
          <h1 className="coffee-customer-title">{title}</h1>
        </header>
        <section className="coffee-customer-surface mx-auto my-6 max-w-xl p-6 text-center sm:p-9" aria-live="polite">
          {status === 'checking' ? (
            <LoadingState variant="inline" message="Đang kiểm tra Wi-Fi của quán…" />
          ) : (
            <>
              <span className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-[#f1e3cd] text-[#87532e]">
                <WifiOff size={22} aria-hidden="true" />
              </span>
              <h2 className="coffee-customer-heading text-xl! sm:text-2xl!">
                {status === 'outside' ? 'Bạn không ở trong khu vực quán' : 'Chưa kiểm tra được kết nối'}
              </h2>
              <p className="mx-auto my-4 max-w-sm text-sm leading-relaxed text-[var(--coffee-muted)]">
                {status === 'outside'
                  ? (blockMessage || 'Bạn không thể gọi món vì không ở trong khu vực quán.')
                  : 'Vui lòng kiểm tra kết nối và thử lại.'}
              </p>
              <button type="button" onClick={() => { setStatus('checking'); void checkAccess(); }}
                className="coffee-customer-pill coffee-customer-primary">
                Kiểm tra lại
              </button>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
