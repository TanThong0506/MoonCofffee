import { useCallback, useEffect, useRef, useState } from 'react';
import { customerBookingApi } from '../../../../../api/public/publicBookingApi';
import { useLiveRefresh } from '../../../../../api/useLiveRefresh';
import { readSessionToken } from '../../../../auth/authSession';

const EMPTY_TABLES = [];

export function useCheckedInTables(customerId) {
  const token = readSessionToken();
  const [snapshot, setSnapshot] = useState(null);
  const request = useRef(0);

  const refresh = useCallback(async () => {
    if (!customerId || !token) return;
    const version = ++request.current;
    try {
      const response = await customerBookingApi.getCheckedInTables();
      if (version !== request.current || token !== readSessionToken()) return;
      const tables = response?.data ?? response;
      setSnapshot({ token, customerId, tables: Array.isArray(tables) ? tables : EMPTY_TABLES });
    } catch {
      if (version === request.current && token === readSessionToken()) {
        setSnapshot({ token, customerId, tables: EMPTY_TABLES, failed: true });
      }
    }
  }, [customerId, token]);

  useEffect(() => {
    void refresh();
    return () => { request.current += 1; };
  }, [refresh]);
  useLiveRefresh(refresh, { enabled: Boolean(customerId && token) });

  const current = token && snapshot?.token === token && snapshot.customerId === customerId ? snapshot : null;
  return {
    tables: current?.tables ?? EMPTY_TABLES,
    loading: Boolean(token && !current),
    failed: Boolean(current?.failed),
    refresh,
  };
}
