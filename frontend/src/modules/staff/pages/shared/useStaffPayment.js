import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useActionDialog } from '../../../../components/ActionDialog';
import { getApiErrorMessage } from '../../../../api/apiErrors';
import { staffPaymentApi } from '../../../../api/staff/staffPaymentApi';
import { getFallbackWaiterId } from '../../../../api/staff/staffApiUtils';
import { isPaidStatus } from '../../../../api/paymentStatus';

const unwrap = (response) => response?.data?.data ?? response?.data ?? response?.result ?? response;
const matchesId = (entry, id) => Number(entry.orderId) === Number(id);

export function getStaffBillAmount(bill) {
  const raw = bill?.amountToPay ?? bill?.finalAmount ?? bill?.totalAmount;
  if (raw == null || raw === '') return null;
  const amount = Number(raw);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

function storageKey() {
  return `smartcoffee_staff_paypal_${getFallbackWaiterId() || 'unknown'}_${window.location.pathname}`;
}

function restore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey()) || '[]');
    return Array.isArray(saved) ? saved.filter((entry) => Number(entry.orderId) > 0) : [];
  } catch {
    return [];
  }
}

export function useStaffPayment({ onPaid, onRefresh, showToast, onPaymentError }) {
  const ask = useActionDialog();
  const [pending, setPending] = useState(restore);
  const [resolvedBill, setResolvedBill] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [checkMessages, setCheckMessages] = useState({});
  const lock = useRef(false);
  const checking = useRef(new Set());
  const callbacks = useRef({ onPaid, onRefresh, showToast, onPaymentError });
  const pendingRef = useRef(pending);
  useLayoutEffect(() => {
    callbacks.current = { onPaid, onRefresh, showToast, onPaymentError };
  }, [onPaid, onRefresh, showToast, onPaymentError]);

  const updatePending = useCallback((entries) => {
    pendingRef.current = entries;
    setPending(entries);
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem(storageKey(), JSON.stringify(pending)); } catch { /* Storage is optional. */ }
  }, [pending]);

  const updateCheckMessage = useCallback((id, message) => {
    setCheckMessages((current) => {
      if ((current[id] ?? '') === message) return current;
      const next = { ...current };
      if (message) next[id] = message;
      else delete next[id];
      return next;
    });
  }, []);

  const removePending = useCallback((id) => {
    updatePending(pendingRef.current.filter((entry) => !matchesId(entry, id)));
    setSelected((current) => Number(current) === Number(id) ? null : current);
    updateCheckMessage(id, '');
  }, [updatePending, updateCheckMessage]);

  const check = useCallback(async (id, manual = false) => {
    const orderId = Number(id);
    const attempt = pendingRef.current.find((entry) => matchesId(entry, orderId));
    if (!attempt || lock.current || checking.current.has(orderId)) return;
    const isCurrent = () => pendingRef.current.includes(attempt);
    checking.current.add(orderId);
    try {
      const status = unwrap(await staffPaymentApi.getPaymentStatus(orderId, attempt.paypalOrderId));
      const invoice = status?.invoice;
      if (!isCurrent()) return;
      if (Number(status?.orderId ?? invoice?.orderId) !== orderId ||
          (invoice && Number(invoice.orderId) !== orderId)) {
        throw new Error('Kết quả thanh toán không khớp đơn.');
      }
      if (isPaidStatus(status.paymentStatus ?? invoice?.paymentStatus)) {
        removePending(orderId);
        if (invoice) callbacks.current.onPaid?.(invoice);
        else callbacks.current.showToast?.(`Đã thanh toán đơn #${orderId} qua PayPal.`, 'success');
        callbacks.current.onRefresh?.();
      } else if (status.paypalPending === false) {
        removePending(orderId);
        callbacks.current.showToast?.(`Đã đóng phiên PayPal của đơn #${orderId}.`, 'info');
        callbacks.current.onRefresh?.();
      } else if (status.paypalPending === true) {
        updateCheckMessage(orderId, manual ? 'PayPal vẫn đang chờ xác nhận.' : '');
      }
    } catch (failure) {
      if (isCurrent()) {
        updateCheckMessage(orderId, getApiErrorMessage(failure, 'Chưa kiểm tra được PayPal. Vui lòng thử lại.'));
      }
    } finally {
      checking.current.delete(orderId);
    }
  }, [removePending, updateCheckMessage]);

  useEffect(() => {
    const tick = () => pendingRef.current.forEach((entry) => check(entry.orderId));
    tick();
    const timer = setInterval(tick, 4000);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, [check]);

  const reopen = (id) => {
    setSelected(id);
    setError('');
    updateCheckMessage(id, '');
  };

  const pay = async (bill, method, customer = {}, replacedPayPalOrderId) => {
    if (lock.current) return;
    if (!bill?.orderId || !bill?.source) {
      callbacks.current.showToast?.('Chọn đơn cần thanh toán hoặc tải lại dữ liệu.', 'error');
      return;
    }
    const existing = bill.source === 'ORDER_DETAIL' && pendingRef.current.find((entry) => matchesId(entry, bill.orderId));
    if (method === 'PAYPAL' && existing && bill.paypalPending !== false
        && (!bill.paypalOrderId || existing.paypalOrderId === bill.paypalOrderId)) {
      reopen(existing.orderId);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    const resolveBill = (orderId) => {
      if (bill.source === 'ORDER_TABLE' && orderId) setResolvedBill({
        from: { source: bill.source, orderId: bill.orderId },
        to: { source: 'ORDER_DETAIL', orderId },
      });
    };
    try {
      if (method === 'CASH') {
        const pendingPayPalId = replacedPayPalOrderId ?? bill.paypalOrderId
          ?? (bill.paypalPending === false ? undefined : existing?.paypalOrderId);
        if (bill.paypalPending && !pendingPayPalId) {
          throw new Error('Vui lòng tải lại đơn để kiểm tra giao dịch PayPal đang chờ.');
        }
        const amountDue = getStaffBillAmount(bill);
        if (amountDue == null) {
          throw new Error('Chưa có tổng tiền hợp lệ. Vui lòng tải lại hóa đơn.');
        }
        const entered = bill.cashReceived ?? await ask({
          title: pendingPayPalId ? 'Đổi sang tiền mặt' : 'Xác nhận thu tiền mặt',
          message: pendingPayPalId
            ? `Đơn #${bill.orderId}. Hệ thống sẽ kiểm tra PayPal trước khi ghi nhận tiền mặt.`
            : `Đơn #${bill.orderId}`,
          field: 'Tiền khách đưa (VNĐ)',
          type: 'number', inputMode: 'decimal', min: amountDue, step: '0.01',
          amountDue, required: true, confirmLabel: 'Xác nhận đã thu',
        });
        if (entered == null) return;
        const cashReceived = Number(entered);
        if (String(entered).trim() === '' || !Number.isFinite(cashReceived) || cashReceived < amountDue) {
          throw new Error('Số tiền khách đưa chưa đủ hoặc không hợp lệ.');
        }
        const invoice = unwrap(await staffPaymentApi.confirmCash(
          bill.orderId, bill.source, customer, cashReceived, amountDue, pendingPayPalId
        ));
        if (invoice?.paymentStatus !== 'PAID' || invoice?.paymentMethod !== 'CASH') {
          throw new Error('Chưa xác minh được kết quả thu tiền. Vui lòng tải lại đơn.');
        }
        if (bill.source === 'ORDER_DETAIL' && pendingRef.current.some((entry) => matchesId(entry, bill.orderId))) {
          removePending(bill.orderId);
        }
        resolveBill(invoice.orderId);
        callbacks.current.onPaid?.(invoice);
        callbacks.current.onRefresh?.();
        return invoice;
      }
      if (method === 'PAYPAL') {
        const qr = unwrap(await staffPaymentApi.createPayPalQr(bill.orderId, bill.source, customer));
        if (!qr?.orderId || !qr?.approveUrl) throw new Error('Không nhận được mã QR PayPal.');
        const receiptItems = (bill.items ?? []).filter((item) => !['CANCELLED', 'IN_CART'].includes(item.status))
          .map((item) => ({ name: item.productName ?? item.name ?? 'Món', quantity: item.quantity ?? 1 }));
        updatePending([...pendingRef.current.filter((entry) => !matchesId(entry, qr.orderId)), {
          ...qr,
          receiptItems,
          tableName: bill.tableName,
          voucherCode: bill.voucherCode,
        }]);
        resolveBill(qr.orderId);
        reopen(qr.orderId);
        callbacks.current.onRefresh?.();
        return;
      }
      throw new Error('Phương thức thanh toán không hợp lệ.');
    } catch (failure) {
      const message = getApiErrorMessage(failure, 'Không thể xử lý giao dịch. Vui lòng thử lại.');
      if (replacedPayPalOrderId) setError(message);
      else if (callbacks.current.onPaymentError) callbacks.current.onPaymentError(message);
      else callbacks.current.showToast?.(message, 'error');
      callbacks.current.onRefresh?.();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const payment = pending.find((entry) => matchesId(entry, selected)) ?? null;
  const close = async () => {
    if (!payment || lock.current) return;
    const { orderId, paypalOrderId } = payment;
    lock.current = true;
    setBusy(true);
    setError('');
    updateCheckMessage(orderId, '');
    try {
      await staffPaymentApi.cancelPayPalQr(orderId, paypalOrderId);
      if (pendingRef.current.includes(payment)) {
        removePending(orderId);
        callbacks.current.showToast?.(`Đã đóng PayPal. Đơn #${orderId} vẫn chưa thanh toán.`, 'info');
        callbacks.current.onRefresh?.();
      }
    } catch (failure) {
      if (pendingRef.current.includes(payment)) {
        setError(getApiErrorMessage(failure, 'Chưa thể đóng phiên PayPal. Vui lòng thử lại.'));
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const switchToCash = () => payment?.paypalOrderId && pay(
    { orderId: payment.orderId, source: 'ORDER_DETAIL', amountToPay: payment.vndAmount },
    'CASH', {}, payment.paypalOrderId
  );

  return { pay, pending, payment, resolvedBill, open: Boolean(payment), busy,
    error: error || checkMessages[payment?.orderId] || '', switchToCash,
    close, reopen, check: () => check(payment?.orderId, true) };
}
