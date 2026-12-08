import { useCallback, useEffect, useRef, useState } from 'react';

export function useResource(load) {
  const [state, setState] = useState({ data: null, pending: true, error: '' });
  const active = useRef(null);
  const refresh = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setState((previous) => ({ ...previous, pending: true, error: '' }));
    try {
      const data = await load(controller.signal);
      if (!controller.signal.aborted) setState({ data, pending: false, error: '' });
    } catch (error) {
      if (!controller.signal.aborted) setState((previous) => ({ ...previous, pending: false, error: error.message }));
    }
  }, [load]);
  useEffect(() => {
    void refresh();
    return () => active.current?.abort();
  }, [refresh]);
  return { ...state, refresh };
}

export function useAction(refresh) {
  const lock = useRef(false);
  const [state, setState] = useState({ pending: false, error: '', success: '' });
  const run = async (perform, success = '', after) => {
    if (lock.current) return false;
    lock.current = true;
    setState({ pending: true, error: '', success: '' });
    try {
      const result = await perform();
      after?.(result);
      await refresh?.();
      setState({ pending: false, error: '', success });
      return true;
    } catch (error) {
      setState({ pending: false, error: error?.message || 'Thao tác chưa thành công. Vui lòng thử lại.', success: '' });
      return false;
    } finally {
      lock.current = false;
    }
  };
  return { ...state, run };
}

export function rows(value) {
  if (Array.isArray(value)) return value;
  return value?.content ?? value?.items ?? [];
}

export function query(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const encoded = search.toString();
  return encoded ? '?' + encoded : '';
}

const amount = new Intl.NumberFormat('vi-VN');
export const money = (value) => amount.format(Number(value) || 0) + ' đ';
export const tableStatuses = {
  EMPTY: 'Bàn trống', OCCUPIED: 'Đang phục vụ', PAYMENT_REQUESTED: 'Chờ thanh toán',
  RESERVED: 'Đã đặt trước', OUT_OF_SERVICE: 'Ngưng phục vụ',
};
export const itemStatuses = {
  AWAITING_CONFIRMATION: 'Chờ xác nhận', PENDING: 'Chờ pha chế', PREPARING: 'Đang pha',
  COMPLETED: 'Chờ giao', SERVED: 'Đã giao', CANCELLED: 'Đã hủy',
};
export const bookingStatuses = {
  PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', COMPLETED: 'Đã nhận bàn',
  CANCELLED: 'Đã hủy', REJECTED: 'Đã từ chối', CANCEL_REQUESTED: 'Yêu cầu hủy',
};
export function bookingTime(value) {
  if (!value) return '';
  const [date, time] = String(value).split('T');
  return time ? time.slice(0, 5) + ' · ' + date.split('-').reverse().join('/') : date;
}
