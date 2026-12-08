import { useCallback, useEffect, useState } from 'react';
import { adminRankApi } from '../../../api/admin/adminRankApi';
import { useLiveRefresh } from '../../../api/useLiveRefresh';

export function useRankCatalog(enabled = true) {
  const [ranks, setRanks] = useState([]);
  const load = useCallback(async () => {
    const list = await adminRankApi.getAll().catch(() => null);
    if (Array.isArray(list)) setRanks(list);
  }, []);

  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);
  useLiveRefresh(load, { enabled });

  return ranks;
}
