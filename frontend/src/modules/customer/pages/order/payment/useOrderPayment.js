import { useActionDialog } from '../../../../../components/ActionDialog';
import { useSearchParams } from 'react-router-dom';
import { useState, useRef, useCallback, useEffect } from 'react';
import { unwrapApiData, getCurrentReturnUrl } from '../shared/orderUtils';
import publicOrderApi from '../../../../../api/public/publicOrderApi';

export const useOrderPayment = (options = {}) => {
  const ask = useActionDialog();
  const { mode = 'DINE_IN', tableId = null } = options;
  const isBooking = mode === 'BOOKING';
  const isTakeaway = mode === 'TAKEAWAY';
  const legacyTakeawayKey = 'smartcoffee_pending_paypal_TAKEAWAY_order';
  const takeawayId = isTakeaway ? options.currentOrder?.id : null;
  const pendingKey = isBooking ? 'smartcoffee_pending_paypal_booking_order'
    : takeawayId ? `${legacyTakeawayKey}:${takeawayId}` : `smartcoffee_pending_paypal_${mode}_${tableId ?? 'order'}`;
  const [searchParams, setSearchParams] = useSearchParams();
  const [isPaying, setIsPaying] = useState(false);
  const [isCancellingPayment, setIsCancellingPayment] = useState(false);
  const [isCheckingPayPal, setIsCheckingPayPal] = useState(false);
  const [paypalModalData, setPaypalModalData] = useState(null);
  const [paymentErrorBanner, setPaymentErrorBanner] = useState(null);
  const pendingPayPalOrderIdRef = useRef(null);
  const opts = useRef(options);
  const busyRef = useRef(false);
  const checkRef = useRef(false);
  const completedRef = useRef(new Set());
  const modalRef = useRef(null);
  opts.current = options;
  modalRef.current = paypalModalData;

  const rememberPending = useCallback((orderId) => {
    pendingPayPalOrderIdRef.current = orderId ? Number(orderId) : null;
    try {
      if (orderId) sessionStorage.setItem(pendingKey, String(orderId));
      else sessionStorage.removeItem(pendingKey);
    } catch { /* storage unavailable */ }
  }, [pendingKey]);
  const clearPendingPayment = useCallback(() => {
    rememberPending(null);
    if (isBooking) {
      try { sessionStorage.removeItem('pending_paypal_booking_id'); } catch { /* ignored */ }
    }
  }, [rememberPending, isBooking]);

  useEffect(() => {
    try {
      if (takeawayId && Number(sessionStorage.getItem(legacyTakeawayKey)) === Number(takeawayId)) {
        sessionStorage.setItem(pendingKey, String(takeawayId));
        sessionStorage.removeItem(legacyTakeawayKey);
      }
      pendingPayPalOrderIdRef.current = isTakeaway && !takeawayId ? null : Number(sessionStorage.getItem(pendingKey)) || null;
    }
    catch { pendingPayPalOrderIdRef.current = null; }
  }, [pendingKey, isTakeaway, takeawayId]);

  const refreshPendingPayment = useCallback(async (manual = false, override = {}) => {
    if (checkRef.current) return;
    const o = opts.current;
    const orderId = Number(override.orderId || pendingPayPalOrderIdRef.current || modalRef.current?.data?.orderId || (isTakeaway ? o.currentOrder?.id : 0));
    let bookingId = override.bookingId || modalRef.current?.data?.bookingId;
    if (isBooking && !bookingId) {
      try { bookingId = sessionStorage.getItem('pending_paypal_booking_id'); } catch { /* ignored */ }
    }
    if ((isBooking && !bookingId) || (!isBooking && !orderId)) return;
    checkRef.current = true;
    if (manual) setIsCheckingPayPal(true);
    try {
      if (isBooking) {
        if (!o.onFetchBookingStatus) return;
        const booking = unwrapApiData(await o.onFetchBookingStatus(bookingId));
        if (!booking || Number(booking.bookingId ?? booking.id) !== Number(bookingId)) return;
        if (booking.paymentMethod !== 'PAYPAL') {
          clearPendingPayment();
          setPaypalModalData(null);
          o.onBookingPayPalFailed?.('Không tìm thấy giao dịch PayPal cho lịch đặt này.');
        } else if (booking.paymentStatus === 'PAID' && ['APPROVED','COMPLETED'].includes(booking.status)) {
          const key = `booking:${bookingId}`;
          clearPendingPayment(); setPaypalModalData(null); setPaymentErrorBanner(null);
          if (!completedRef.current.has(key)) {
            completedRef.current.add(key);
            o.onBookingPayPalSuccess?.(booking.bookingId ?? bookingId, 'Đặt bàn đã được xác nhận và thanh toán thành công.');
          }
        } else if (['CANCELLED','REJECTED'].includes(booking.status)) {
          const msg = booking.paymentStatus === 'PAID' ? 'PayPal đã thu tiền nhưng booking chưa được duyệt. Liên hệ quán để đối soát/hoàn tiền.' : (booking.cancelReason || 'Đặt bàn đã bị hủy hoặc từ chối.');
          clearPendingPayment(); setPaypalModalData(null);
          setPaymentErrorBanner({ title: 'Đặt bàn chưa được xác nhận', message: msg });
          o.onBookingPayPalFailed?.(msg);
        } else if (manual) {
          setPaymentErrorBanner({ title: 'Chưa xác nhận đặt bàn', message: 'Đang chờ máy chủ xác minh thanh toán và duyệt đặt bàn.' });
        }
        return;
      }
      // Tại bàn, chỉ đọc hóa đơn thuộc phiên bàn hiện tại, tránh nhầm OrderTable ID với OrderDetail ID.
      const order = isTakeaway
        ? unwrapApiData(await publicOrderApi.getOrderById(orderId))
        : await publicOrderApi.getSessionBillsOfTable(tableId).then(res => {
            const bills = unwrapApiData(res);
            return Array.isArray(bills) ? bills.find(b => b.source === "ORDER_DETAIL" && Number(b.id) === orderId) : null;
          });
      if (!order || Number(order.id) !== orderId) {
        if (manual) o.showToast?.('error', 'Chưa tìm thấy hóa đơn. Không thanh toán lại nếu đã bị trừ tiền.');
        return;
      }
      if (order.paymentStatus === 'PAID') {
        clearPendingPayment(); setPaypalModalData(null); setPaymentErrorBanner(null);
        const key = `order:${orderId}`;
        if (!completedRef.current.has(key)) {
          completedRef.current.add(key);
          if (isTakeaway) {
            if (o.onPayPalSuccessTakeaway) o.onPayPalSuccessTakeaway(order);
            else o.setCurrentOrder?.(order);
            // Trang mang về đồng bộ lại đơn và hiển thị kết quả.
          } else {
            o.onTriggerPaidReceipt?.(order, orderId, null, order.paymentMethod || 'PAYPAL');
          }
        }
        await o.onSyncAfterPayment?.();
      } else if (order.paymentStatus === 'UNPAID' && order.paypalPending === false && (!isTakeaway || order.items?.some(i => i.status !== 'CANCELLED'))) {
        clearPendingPayment(); setPaypalModalData(null);
        setPaymentErrorBanner({title:'PayPal chưa hoàn tất',message:'Hóa đơn vẫn chưa thanh toán. Hãy chọn lại PayPal hoặc chủ động chọn tiền mặt.'});
        if (isTakeaway) o.onPayPalFailedTakeaway?.();
      } else if (['FAILED','CANCELLED'].includes(order.paymentStatus) ||
          (isTakeaway && Array.isArray(order.items) && order.items.every(i => i.status === 'CANCELLED'))) {
        clearPendingPayment(); setPaypalModalData(null);
        setPaymentErrorBanner({title:'Đơn chưa được xác nhận',message:'Giao dịch không hoàn tất. Kiểm tra đơn trước khi thử lại.'});
        if (isTakeaway) { o.setCurrentOrder?.(order); o.onPayPalFailedTakeaway?.(); }
      } else if (manual) {
        o.showToast?.('info', 'Chưa ghi nhận thanh toán thành công. Hãy kiểm tra lại sau; không trả tiền lần nữa nếu đã bị trừ tiền.');
      }
    } catch (err) {
      if (isBooking && err?.response?.status === 404 && err.response.data?.message === 'Không tìm thấy đơn đặt bàn!') {
        clearPendingPayment();
        setPaypalModalData(null);
        o.onBookingPayPalFailed?.('Phiên thanh toán đã hết hạn. Vui lòng chọn bàn và thử thanh toán PayPal lại.');
      } else if (manual) {
        o.showToast?.('error', err?.response?.data?.message || 'Chưa thể kiểm tra giao dịch. Giữ nguyên đơn và thử kiểm tra lại.');
      }
    } finally {
      checkRef.current = false;
      if (manual) setIsCheckingPayPal(false);
    }
  }, [isBooking, isTakeaway, tableId, clearPendingPayment]);

  // URL callback chỉ là tín hiệu đồng bộ. Không dựa vào query để đánh dấu PAID.
  useEffect(() => {
    const status = (searchParams.get('paypalStatus') || searchParams.get('status') || searchParams.get('payment') || '').toLowerCase();
    const orderId = Number(searchParams.get('orderId'));
    const bookingId = Number(searchParams.get('bookingId'));
    if (!['success','paid','completed','failed','cancelled','cancel','error'].includes(status)) return;
    if (isBooking && (!Number.isSafeInteger(bookingId) || bookingId <= 0)) return;
    if (!isBooking && bookingId) return;
    if (isTakeaway && orderId !== Number(opts.current.currentOrder?.id || pendingPayPalOrderIdRef.current)) return;
    if (!isBooking && !isTakeaway && pendingPayPalOrderIdRef.current && orderId !== pendingPayPalOrderIdRef.current) return;
    // Giữ pending kể cả callback error để tiếp tục kiểm tra.
    if (orderId) rememberPending(orderId);
    if (isBooking) opts.current.onBookingPayPalReturn?.(bookingId);
    if (['failed','cancelled','cancel','error'].includes(status)) {
      setPaymentErrorBanner({
        title: status === 'error' ? 'Chưa xác nhận được thanh toán' : 'Giao dịch chưa hoàn tất',
        message: isBooking
          ? 'Nếu chưa thanh toán, hãy chọn Thử lại PayPal. Đặt bàn sẽ được xác nhận sau khi PayPal báo đã thu tiền.'
          : searchParams.get('message') || 'Kiểm tra trạng thái trên máy chủ trước khi thử lại.',
      });
      // Không xóa bill/booking. Backend mới là nơi quyết định kết quả.
    }
    const next = new URLSearchParams(searchParams);
    ['paypalStatus','status','payment','cancel','success','message','reason','error','orderId','bookingId','token','PayerID'].forEach(k => next.delete(k));
    setSearchParams(next, {replace:true});
    void refreshPendingPayment(false, {orderId,bookingId});
    void opts.current.onSyncAfterPayment?.();
  }, [searchParams, setSearchParams, isBooking, isTakeaway, rememberPending, refreshPendingPayment]);

  // Polling tiếp tục khi đóng modal, quay lại tab, hoặc callback ở điện thoại khác.
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible' && (!isTakeaway || pendingPayPalOrderIdRef.current)) void refreshPendingPayment(); };
    check();
    const timer = setInterval(check, 4000);
    window.addEventListener('focus', check);
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(timer); window.removeEventListener('focus',check); window.removeEventListener('pageshow',check); document.removeEventListener('visibilitychange',check); };
  }, [refreshPendingPayment, isTakeaway]);

  const openBookingPayPalQr = useCallback(async ({bookingId, orderDetailId, tableName, vndAmount}) => {
    if (!bookingId || !orderDetailId) throw new Error('Thiếu mã booking hoặc hóa đơn.');
    rememberPending(orderDetailId);
    try { localStorage.setItem('payment_context','BOOKING'); sessionStorage.setItem('pending_paypal_booking_id',String(bookingId)); } catch { /* ignored */ }
    // Nếu khởi tạo lỗi, không tự hủy booking vì kết quả có thể chưa rõ.
    const res = await publicOrderApi.createPayPalQr(orderDetailId, getCurrentReturnUrl());
    const data = unwrapApiData(res);
    if (!data?.approveUrl) throw new Error(res?.message || 'Không thể tạo QR PayPal.');
    setPaypalModalData({ status:'SUCCESS', orderId:orderDetailId, data:{...data,bookingId,orderId:orderDetailId,tableName,vndAmount:data.vndAmount ?? vndAmount} });
    setPaymentErrorBanner(null);
  }, [rememberPending]);

  const requestPayPalCheckout = async (bill) => {
    const o = opts.current;
    const returnUrl = getCurrentReturnUrl();
    let res, orderId;
    if (isTakeaway) {
      orderId = o.currentOrder?.id || pendingPayPalOrderIdRef.current;
      if (!orderId || o.currentOrder?.paymentStatus === 'PAID') throw new Error('Không có đơn chưa thanh toán.');
      res = await publicOrderApi.createPayPalQr(orderId, returnUrl);
    } else if (bill) {
      res = await publicOrderApi.requestPayment(tableId, 'PAYPAL', o.getCustomerEmail?.(), returnUrl, bill);
    } else if (pendingPayPalOrderIdRef.current) {
      orderId = pendingPayPalOrderIdRef.current;
      // Tạo lại QR đúng bill đang chờ, không gộp món mới vào giao dịch cũ.
      const bills = unwrapApiData(await publicOrderApi.getSessionBillsOfTable(tableId));
      const bill = Array.isArray(bills) && bills.find(b => b.source === "ORDER_DETAIL" && Number(b.id) === Number(orderId));
      if (!bill || bill.paymentStatus === 'PAID') { clearPendingPayment(); throw new Error('Bill cũ không còn chờ thanh toán. Hãy đồng bộ lại và chọn thanh toán.'); }
      res = await publicOrderApi.createPayPalQr(orderId, returnUrl);
    } else {
      res = await publicOrderApi.requestPayment(tableId, 'PAYPAL', o.getCustomerEmail?.(), returnUrl);
    }
    const data = unwrapApiData(res);
    if (!data?.approveUrl) throw new Error(res?.message || 'Không thể tạo mã QR PayPal.');
    orderId = data.orderId || res?.orderId || orderId;
    if (!orderId) throw new Error('Máy chủ chưa trả mã hóa đơn.');
    rememberPending(orderId);
    setPaypalModalData({status:'SUCCESS', paymentMethod:'PAYPAL', orderId, data:{...data,orderId}});
    setPaymentErrorBanner(null);
  };

  const handleRequestPayment = async (method, onCloseCart, bill = null) => {
    const o = opts.current;
    if (busyRef.current || isBooking || (!isTakeaway && !tableId)
        || (!bill && !o.currentOrder?.id && !pendingPayPalOrderIdRef.current)) return;
    if (!isTakeaway && o.localCart?.length && !bill && !pendingPayPalOrderIdRef.current) {
      o.showToast?.('error','Hãy gửi món trong giỏ trước khi thanh toán.'); return;
    }
    busyRef.current = true; setIsPaying(true);
    try {
      if (method === 'PAYPAL') { await requestPayPalCheckout(bill); onCloseCart?.(); }
      else if (!isTakeaway && method === 'CASH') {
        if (pendingPayPalOrderIdRef.current) throw new Error('Hãy kiểm tra hoặc hủy giao dịch PayPal đang chờ trước khi đổi sang tiền mặt.');
        const res = await publicOrderApi.requestPayment(tableId, 'CASH', o.getCustomerEmail?.(), null, bill);
        if (res?.status === 'ERROR') throw new Error(res.message);
        setPaymentErrorBanner(null);
        o.pushNotification?.('Yêu cầu tính tiền',res?.message || 'Đã gửi yêu cầu nhận tiền mặt cho phục vụ và thu ngân.','PAYMENT');
      }
      await o.onSyncAfterPayment?.();
    } catch (err) {
      const message = err?.response?.data?.message || err.message || 'Chưa xác nhận được yêu cầu thanh toán.';
      setPaymentErrorBanner({title:'Chưa hoàn tất yêu cầu thanh toán',message});
    } finally { busyRef.current = false; setIsPaying(false); }
  };
  const handleCancelPaymentRequest = async (silent = false, bill = null) => {
    if (isTakeaway || isBooking || !tableId || busyRef.current) return;
    busyRef.current = true; setIsCancellingPayment(true);
    try {
      const selectedId = bill?.source === 'ORDER_DETAIL' ? (bill.orderId ?? bill.id) : null;
      if (pendingPayPalOrderIdRef.current && (!selectedId || Number(selectedId) === pendingPayPalOrderIdRef.current)) {
        const response = await publicOrderApi.cancelPayPalDraft(pendingPayPalOrderIdRef.current, modalRef.current?.data?.paypalOrderId || null);
        if (response?.success === false) throw new Error(response.message);
        clearPendingPayment(); setPaypalModalData(null);
      } else {
        const res = unwrapApiData(await publicOrderApi.cancelPaymentRequest(tableId, selectedId));
        if (res?.id) opts.current.setCurrentOrder?.(res);
      }
      if (!silent) opts.current.showToast?.('success','Đã hủy yêu cầu thanh toán.');
      await opts.current.onSyncAfterPayment?.();
    } catch (err) { if (!silent) opts.current.showToast?.('error',err?.response?.data?.message || err.message || 'Chưa thể xác nhận hủy giao dịch.'); }
    finally { busyRef.current = false; setIsCancellingPayment(false); }
  };
  const handleCancelPayPal = async () => {
    const orderId = pendingPayPalOrderIdRef.current || modalRef.current?.data?.orderId;
    if (!orderId || busyRef.current || checkRef.current) return;
    busyRef.current = true; setIsCancellingPayment(true);
    try {
      if (!(await ask({
        title: 'Hủy giao dịch PayPal',
        message: 'Nếu đã trả tiền, hãy kiểm tra trạng thái giao dịch trước khi hủy.',
        confirmLabel: 'Hủy giao dịch', danger: true,
      }))) return;
      if (checkRef.current) return;
      const result = await publicOrderApi.cancelPayPalDraft(orderId, modalRef.current?.data?.paypalOrderId || null, isTakeaway);
      if (result?.success === false) throw new Error(result.message);
      if (isBooking || isTakeaway) await refreshPendingPayment(false);
      else {
        clearPendingPayment(); setPaypalModalData(null);
        await opts.current.onSyncAfterPayment?.();
      }
      opts.current.showToast?.('info', 'Đã gửi yêu cầu hủy. Kiểm tra lại trạng thái đơn.');
    } catch (err) {
      opts.current.showToast?.('error', err?.response?.data?.message || err.message || 'Chưa xác nhận được hủy giao dịch.');
    } finally { busyRef.current = false; setIsCancellingPayment(false); }
  };
  const handleClosePayPalModal = () => { setPaypalModalData(null); void opts.current.onSyncAfterPayment?.(); };
  const handleRegeneratePayPalQr = async () => {
    if (busyRef.current || isBooking) return;
    busyRef.current = true; setIsPaying(true);
    try { await requestPayPalCheckout(); }
    catch (err) { opts.current.showToast?.('error',err?.response?.data?.message || err.message); }
    finally { busyRef.current = false; setIsPaying(false); }
  };
  const handleManualCheckPayPal = () => refreshPendingPayment(true);
  return {isPaying,isCancellingPayment,isCheckingPayPal,paypalModalData,setPaypalModalData,paymentErrorBanner,setPaymentErrorBanner,pendingPayPalOrderIdRef,clearPendingPayment,refreshPendingPayment,openBookingPayPalQr,handleRequestPayment,handleCancelPaymentRequest,handleCancelPayPal,handleClosePayPalModal,handleRegeneratePayPalQr,handleManualCheckPayPal};
};
