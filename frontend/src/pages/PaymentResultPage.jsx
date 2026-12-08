import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  CheckCircle2, XCircle, Home, ChevronLeft, CalendarCheck,
  Loader2, RefreshCw, AlertCircle,
} from 'lucide-react';
import publicPaymentApi from '../api/public/publicPaymentApi';
import publicOrderApi from '../api/public/publicOrderApi';
import { customerBookingApi } from '../api/public/publicBookingApi';

const positiveId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
const readStorage = (name, key) => {
  try { return window[name].getItem(key); } catch { return null; }
};
const unwrap = (response) => response?.data ?? response;

// Không dùng payment_context hoặc ID bàn cũ một cách vô điều kiện.
// Chỉ dùng trạng thái lưu cục bộ để tìm đường quay lại đúng đơn.
function resolveContext(params) {
  const orderId = positiveId(params.get('orderId'));
  const urlBookingId = positiveId(params.get('bookingId'));
  const type = (params.get('type') || '').toUpperCase();
  const pendingBookingOrder = positiveId(readStorage('sessionStorage', 'smartcoffee_pending_paypal_booking_order'));
  const storedBookingId = positiveId(readStorage('sessionStorage', 'pending_paypal_booking_id'));
  const bookingId = urlBookingId || (orderId && pendingBookingOrder === orderId ? storedBookingId : null);
  const isBooking = Boolean(bookingId) || type === 'BOOKING';
  if (isBooking) return { orderId, bookingId, mode: 'BOOKING', tableId: null };

  // Ưu tiên tham chiếu chính xác tới hóa đơn đang thanh toán của phiên hiện tại.
  const tables = new Set();
  if (orderId) {
    try {
      const prefix = 'smartcoffee_pending_paypal_DINE_IN_';
      for (let i = 0; i < sessionStorage.length; i += 1) {
        const key = sessionStorage.key(i);
        if (key?.startsWith(prefix) && positiveId(sessionStorage.getItem(key)) === orderId) {
          const id = positiveId(key.slice(prefix.length));
          if (id) tables.add(id);
        }
      }
    } catch { /* storage unavailable */ }
  }
  let activeTakeawayId = null;
  try {
    activeTakeawayId = positiveId(JSON.parse(readStorage('localStorage', 'smartcoffee_active_takeaway_order') || 'null')?.id);
  } catch { /* invalid stored data */ }
  const pendingTakeawayId = positiveId(readStorage('sessionStorage', 'smartcoffee_pending_paypal_TAKEAWAY_order'));
  const matchesTakeaway = Boolean(orderId && (orderId === pendingTakeawayId || orderId === activeTakeawayId));
  const explicitTable = positiveId(params.get('tableId'));
  if (matchesTakeaway && !tables.size && !explicitTable) return { orderId, mode: 'TAKEAWAY', tableId: null };
  if (tables.size === 1 && !matchesTakeaway) return { orderId, mode: 'DINE_IN', tableId: [...tables][0] };
  // tableId từ URL chỉ là gợi ý; cần xác minh bill thuộc phiên bàn bên dưới.
  if (explicitTable && !matchesTakeaway) return { orderId, mode: 'DINE_IN', tableId: explicitTable };
  if (type === 'TAKEAWAY' && !tables.size) return { orderId, mode: 'TAKEAWAY', tableId: null };
  return { orderId, mode: 'UNKNOWN', tableId: null };
}

const pending = (message) => ({ kind: 'pending', message });

async function verifyPayment(context, returnStatus) {
  const { orderId, bookingId, mode } = context;
  if (!orderId && mode !== 'BOOKING') return pending('Không có mã hóa đơn để kiểm tra. Vui lòng quay lại đơn hàng hoặc liên hệ quán.');
  if (mode === 'BOOKING') {
    if (!bookingId) return pending('Thiếu mã đặt bàn. Vui lòng kiểm tra trong trang đặt bàn.');
    const booking = unwrap(await customerBookingApi.getBookingDetail(bookingId));
    if (positiveId(booking?.bookingId) !== bookingId || (orderId && positiveId(booking?.orderDetailId) !== orderId)) {
      return pending('Chưa xác minh được hóa đơn liên kết với đơn đặt bàn.');
    }
    if (booking.paymentStatus === 'PAID' && booking.paymentMethod === 'PAYPAL') {
      if (['APPROVED', 'COMPLETED'].includes(booking.status)) return { kind: 'success', message: 'Đơn đặt bàn đã thanh toán và được xác nhận.' };
      return { kind: 'review', message: 'Hệ thống đã ghi nhận tiền nhưng đặt bàn chưa được xác nhận. Vui lòng liên hệ quán để đối soát. Không thanh toán lần nữa.' };
    }
    if (booking.paymentStatus === 'PAID') return { kind: 'review', message: 'Đơn đã được thanh toán bằng phương thức khác. Không cần thanh toán PayPal lần nữa.' };
    if (['CANCELLED', 'REJECTED'].includes(booking.status)) return { kind: 'failed', message: 'Máy chủ xác nhận đơn đặt bàn đã bị hủy hoặc từ chối. Nếu đã bị trừ tiền, vui lòng liên hệ quán.' };
    return pending('Đang chờ máy chủ xác minh thanh toán và duyệt đặt bàn.');
  }
  const order = unwrap(await publicPaymentApi.getOrderById(orderId));
  if (positiveId(order?.id) !== orderId) return pending('Chưa tìm được đúng hóa đơn.');
  if (order.paymentStatus === 'PAID') {
    if (order.paymentMethod !== 'PAYPAL') return { kind: 'review', message: 'Hóa đơn đã được trả bằng phương thức khác. Không thanh toán lại.' };
    return { kind: 'success' };
  }
  if (returnStatus === 'cancelled' && order.paymentStatus === 'UNPAID' && order.paypalPending === false) {
    return { kind: 'cancelled', message: 'Đã đóng phiên PayPal. Đơn hàng vẫn chưa thanh toán.' };
  }
  if (['CANCELLED', 'FAILED'].includes(order.paymentStatus)) return { kind: 'failed', message: 'Máy chủ xác nhận giao dịch chưa hoàn tất. Nếu đã bị trừ tiền, hãy liên hệ quán.' };
  return pending('Hệ thống chưa ghi nhận thanh toán hoàn tất. Vui lòng kiểm tra lại; không trả tiền lần nữa nếu đã bị trừ tiền.');
}

const PaymentResultPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const query = searchParams.toString();
  const returnStatus = searchParams.get('status');
  const context = useMemo(() => resolveContext(new URLSearchParams(query)), [query]);
  const { orderId, bookingId, mode, tableId } = context;
  const [result, setResult] = useState({ kind: 'checking', message: '' });
  const [verifiedTable, setVerifiedTable] = useState(null);
  const [retry, setRetry] = useState(0);
  const [countdown, setCountdown] = useState(5);
  // Gắn kết quả vào đúng query để không hiện dữ liệu cũ khi URL thay đổi.
  const current = result.query === query ? result : { kind: 'checking', message: '' };
  const isBooking = mode === 'BOOKING';
  const isSuccess = current.kind === 'success';
  const isChecking = current.kind === 'checking';

  useEffect(() => {
    let active = true;
    let timer;
    let attempts = 0;
    setResult({ query, kind: 'checking', message: '' });
    setVerifiedTable(null);
    setCountdown(5);
    const check = async () => {
      let next;
      try {
        next = await verifyPayment(context, returnStatus);
      } catch {
        next = pending('Chưa thể xác minh với máy chủ. Vui lòng kiểm tra lại hoặc liên hệ quán nếu đã bị trừ tiền.');
      }
      if (!active) return;
      // Xác nhận đúng phiên bàn trước khi điều hướng tới mã bàn.
      if (mode === 'DINE_IN' && tableId && orderId) {
        try {
          const bills = unwrap(await publicOrderApi.getSessionBillsOfTable(tableId));
          if (active && Array.isArray(bills) && bills.some(b => positiveId(b.id ?? b.orderId) === orderId)) {
            setVerifiedTable({ query, id: tableId });
          }
        } catch { /* Không suy đoán bàn nếu API không xác minh được. */ }
      }
      if (!active) return;
      setResult({ query, ...next });
      attempts += 1;
      if (next.kind === 'pending' && attempts < 6 && (orderId || bookingId)) timer = setTimeout(check, 4000);
    };
    void check();
    return () => { active = false; clearTimeout(timer); };
  }, [context, query, retry, mode, tableId, orderId, bookingId, returnStatus]);

  const confirmedTableId = verifiedTable?.query === query ? verifiedTable.id : null;
  const target = useMemo(() => {
    const params = new URLSearchParams();
    if (orderId) params.set('orderId', String(orderId));
    if (isSuccess) params.set('payment', 'success');
    else if (['failed', 'cancelled'].includes(current.kind)) params.set('payment', current.kind);
    else if (current.kind !== 'checking') params.set('payment', 'error');
    if (isBooking) {
      if (bookingId) params.set('bookingId', String(bookingId));
      if (isSuccess) params.set('tab', 'history');
      return `/booking?${params.toString()}`;
    }
    if (confirmedTableId) return `/order/table/${confirmedTableId}?${params.toString()}`;
    if (mode === 'TAKEAWAY') return `/order/takeaway?${params.toString()}`;
    return '/menu';
  }, [orderId, bookingId, isBooking, isSuccess, current.kind, confirmedTableId, mode]);

  const canAutoReturn = isSuccess && (isBooking || Boolean(confirmedTableId) || mode === 'TAKEAWAY');
  const handleBack = useCallback(() => navigate(target, { replace: true }), [navigate, target]);
  useEffect(() => {
    if (!canAutoReturn) return;
    setCountdown(5);
    const timer = setInterval(() => setCountdown(prev => Math.max(0, prev - 1)), 1000);
    const redirect = setTimeout(handleBack, 5000);
    return () => { clearInterval(timer); clearTimeout(redirect); };
  }, [canAutoReturn, handleBack]);

  const failed = ['failed', 'cancelled'].includes(current.kind);
  const iconStyle = isSuccess ? 'bg-emerald-50 text-emerald-600' : failed ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-700';
  const title = isSuccess ? (isBooking ? 'Đặt bàn và thanh toán thành công' : 'Thanh toán thành công')
    : isChecking ? 'Đang xác minh thanh toán'
    : current.kind === 'review' ? 'Cần đối soát giao dịch'
    : current.kind === 'cancelled' ? 'Đã đóng PayPal' : 'Thanh toán chưa hoàn tất';
  const bookingBackLabel = isSuccess ? 'Xem lịch sử'
    : current.kind === 'review' ? 'Quay lại đặt bàn' : 'Thử lại PayPal';
  const backLabel = isBooking ? bookingBackLabel : confirmedTableId ? 'Quay lại bàn' : mode === 'TAKEAWAY' ? 'Quay lại đơn mang về' : 'Quay lại thực đơn';
  const isBackNavigation = !isBooking || current.kind === 'review';

  return (
    <div className="coffee-customer-theme coffee-customer-backdrop flex min-h-dvh items-center justify-center p-4">
      <div className="coffee-customer-surface w-full max-w-md p-5 text-center sm:p-8">
        <div className={`w-20 h-20 mx-auto mb-5 rounded-full flex items-center justify-center ${iconStyle}`}>
          {isSuccess ? <CheckCircle2 className="w-12 h-12" /> : failed ? <XCircle className="w-12 h-12" /> : isChecking ? <Loader2 className="w-12 h-12 animate-spin" /> : <AlertCircle className="w-12 h-12" />}
        </div>
        <p className={`text-xs font-bold tracking-widest uppercase mb-2 ${isSuccess ? 'text-emerald-600' : failed ? 'text-rose-600' : 'text-amber-700'}`}>
          PayPal
        </p>
        <h1 className="coffee-customer-heading mb-2 text-[var(--coffee-ink)]">{title}</h1>
        <div aria-live="polite" className="mb-6 space-y-2 text-sm text-[var(--coffee-muted)]">
          {orderId && <p>Hóa đơn <span className="font-bold text-[#2C1E16]">#{orderId}</span></p>}
          {isBooking && bookingId && <p>Đặt bàn #{bookingId}</p>}
          {isChecking ? <p>Đang kiểm tra trạng thái thực tế trên máy chủ...</p> : current.message && <p>{current.message}</p>}
          {isSuccess && isBooking && <p>Hẹn gặp quý khách tại quán!</p>}
          {canAutoReturn && isBackNavigation && <p>Tự quay lại sau {countdown} giây.</p>}
        </div>
        {!isSuccess && (
          <button type="button" disabled={isChecking} onClick={() => setRetry(v => v + 1)} className="coffee-customer-pill mb-3 w-full disabled:opacity-50">
            <RefreshCw aria-hidden="true" className={`size-4 ${isChecking ? 'animate-spin' : ''}`} /> Kiểm tra lại
          </button>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={handleBack} aria-label={isBackNavigation ? backLabel : undefined}
            className={`coffee-customer-pill${isBackNavigation ? ' coffee-customer-icon-button' : ''}`}>
            {isBackNavigation ? <ChevronLeft size={20} aria-hidden="true" /> : <>
              <CalendarCheck size={16} aria-hidden="true" />
              {backLabel}{canAutoReturn ? ` (${countdown}s)` : ''}
            </>}
          </button>
          <button type="button" onClick={() => navigate('/', { replace: true })} className="coffee-customer-pill coffee-customer-primary">
            <Home className="size-4" aria-hidden="true" /> Về trang chủ
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaymentResultPage;
