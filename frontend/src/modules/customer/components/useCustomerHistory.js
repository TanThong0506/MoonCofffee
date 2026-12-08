import { useCallback, useEffect, useRef, useState } from 'react';
import { getApiErrorMessage } from '../../../api/apiErrors';

const empty = { items: [], hasMore: false, page: -1, error: '', loading: false, loadingMore: false };

export default function useCustomerHistory(loadPage, { enabled = true, errorMessage, itemId }) {
  const current = useRef(empty);
  const request = useRef(null);
  const activeFetch = useRef(null);
  const [view, setView] = useState(empty);

  const update = useCallback((next) => {
    current.current = next;
    setView(next);
  }, []);

  const fetchPages = useCallback(async (mode) => {
    if (!enabled) return;
    if (request.current && (mode === 'refresh' || (mode === 'more' && current.current.loadingMore))) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const previous = current.current.loadPage === loadPage ? current.current : empty;
    const append = mode === 'more';
    const first = append ? previous.page + 1 : 0;
    const last = mode === 'refresh' ? Math.max(previous.page, 0) : first;
    if (mode !== 'refresh') {
      update({
        ...(append ? previous : empty),
        loadPage, loading: !append, loadingMore: append, error: '',
      });
    }

    try {
      const items = append ? [...previous.items] : [];
      const seen = new Set(items.map(itemId));
      let hasMore = false;
      for (let page = first; page <= last; page++) {
        const data = await loadPage(page, controller.signal);
        if (controller.signal.aborted) return;
        for (const item of data.items) {
          const id = itemId(item);
          if (!seen.has(id)) {
            seen.add(id);
            items.push(item);
          }
        }
        hasMore = data.hasMore;
        if (!hasMore || page === last) {
          update({ ...empty, loadPage, items, hasMore, page });
          break;
        }
      }
    } catch (error) {
      if (!controller.signal.aborted && mode !== 'refresh') {
        update({ ...previous, loadPage, loading: false, loadingMore: false, error: getApiErrorMessage(error, errorMessage) });
      }
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [enabled, errorMessage, itemId, loadPage, update]);

  useEffect(() => {
    activeFetch.current = enabled ? fetchPages : null;
    void activeFetch.current?.('reset');
    return () => {
      activeFetch.current = null;
      request.current?.abort();
      request.current = null;
    };
  }, [enabled, fetchPages]);

  const reload = useCallback(() => activeFetch.current?.('reset'), []);
  const refresh = useCallback(() => activeFetch.current?.('refresh'), []);
  const loadMore = useCallback(() => {
    if (current.current.hasMore) {
      return activeFetch.current?.('more');
    }
  }, []);

  const result = enabled && view.loadPage === loadPage ? view : { ...empty, loading: enabled };
  return { ...result, reload, refresh, loadMore };
}
