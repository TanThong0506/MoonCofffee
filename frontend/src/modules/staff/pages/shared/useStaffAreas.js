import { useCallback, useEffect, useRef, useState } from 'react';
import { publicAreasApi } from '../../../../api/public/publicAreasApi';
import { getApiErrorMessage } from '../../../../api/apiErrors';

export default function useStaffAreas() {
  const [state, setState] = useState({ areas: [], loading: true, error: '' });
  const request = useRef(null);
  const cancel = useCallback(() => request.current?.abort(), []);
  const refresh = useCallback(() => {
    cancel();
    const controller = new AbortController();
    request.current = controller;
    return publicAreasApi.getAllAreas({ signal: controller.signal }).then((response) => {
      if (controller.signal.aborted) return;
      const areas = response?.data ?? response;
      setState({ areas: Array.isArray(areas) ? areas : [], loading: false, error: '' });
    }).catch((error) => {
      if (controller.signal.aborted) return;
      setState((previous) => ({ ...previous, loading: false, error: getApiErrorMessage(error, 'Không tải được danh sách khu vực.') }));
    });
  }, [cancel]);

  useEffect(() => {
    void refresh();
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      cancel();
    };
  }, [refresh, cancel]);

  return { ...state, refresh };
}
