import { STORE_NAME } from '../../../config/storeBrand';
import BrandMark from '../../../components/BrandMark';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, ReceiptText } from 'lucide-react';
import { RatingStars } from '../../../components/RatingStars';
import CustomerDisclosure from '../components/CustomerDisclosure';
import LoadingState from '../../../components/LoadingState';
import { getApiErrorMessage } from '../../../api/apiErrors';
import { isPaidStatus } from '../../../api/paymentStatus';
import customerOrderApi from '../../../api/public/publicCustomerOderapi';
import { catalogPrice } from '../components/CustomerComboCard';
import CustomerNotice from '../components/CustomerNotice';
import CustomerHistoryControls from '../components/CustomerHistoryControls';
import useCustomerHistory from '../components/useCustomerHistory';
import '../components/customerExperience.css';

const unwrap = (response) => response?.result ?? response?.data?.data ?? response?.data ?? response;
const orderId = (order) => order.id ?? order.orderId;
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
const paid = (order) => isPaidStatus(order?.paymentStatus ?? order?.payment_status);
const paymentLabel = { PAID: 'Đã thanh toán', PAID_ADVANCE: 'Đã trả trước', UNPAID: 'Chưa thanh toán', PARTIALLY_PAID: 'Đã thanh toán một phần', CANCELLED: 'Đã hủy' };
const methodLabel = { CASH: 'Tiền mặt', PAYPAL: 'PayPal', BANK_TRANSFER: 'Chuyển khoản', CARD: 'Thẻ' };
const typeLabel = { DINE_IN: 'Tại bàn', TAKEAWAY: 'Mang về', BOOKING: 'Đặt bàn' };
const orderPlace = (order) => order.orderType === 'TAKEAWAY' ? 'Mang về' :
  [order.areaName, order.tableLabel].filter(Boolean).join(' · ') || order.tableName || typeLabel[order.orderType];
const itemLabel = { AWAITING_CONFIRMATION: 'Chờ phục vụ xác nhận', PENDING: 'Chờ pha chế', PREPARING: 'Đang pha chế', COMPLETED: 'Đã pha xong', SERVED: 'Đã phục vụ' };

function orderDate(value) {
  if (!value) return '';
  const date = Array.isArray(value) ? new Date(value[0], value[1] - 1, ...value.slice(2, 6)) : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

function OrderHistoryCard({ order, highlighted }) {
  const id = orderId(order);
  const panelId = useId();
  const card = useRef(null);
  const [expanded, setExpanded] = useState(highlighted);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const loading = expanded && !Array.isArray(order.items) && !detail && !error && Boolean(id);
  const summary = detail ? { ...order, ...detail } : order;
  const voucherCode = summary.voucherCode?.trim();
  const feedbackRating = order.feedbackRating;
  const items = (summary.items ?? []).filter((item) => !['CANCELLED', 'IN_CART'].includes(item.status));

  useEffect(() => {
    if (!highlighted) return;
    const frame = requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' }));
    return () => cancelAnimationFrame(frame);
  }, [highlighted]);

  useEffect(() => {
    if (!loading) return;
    let alive = true;
    customerOrderApi.getOrderDetailById(id).then((response) => {
      if (alive) setDetail(unwrap(response));
    }).catch((err) => {
      if (alive) setError(getApiErrorMessage(err, 'Chưa tải được chi tiết hóa đơn.'));
    });
    return () => { alive = false; };
  }, [id, loading, attempt]);

  const setOpen = () => {
    setExpanded(!expanded);
  };
  const productId = (item) => item.productId ?? item.product?.id;
  const reviewLink = (mode, item) => {
    const params = new URLSearchParams({ orderId: id, mode });
    if (item && productId(item)) params.set('productId', productId(item));
    if (item?.id) params.set('orderItemId', item.id);
    return `/customer/feedback?${params}`;
  };

  return (
    <article ref={card} className={`coffee-invoice-row scroll-mt-24 ${highlighted ? 'ring-2 ring-[#b68755]/65' : ''}`}>
      <button type="button" aria-expanded={expanded} aria-controls={panelId} onClick={setOpen}
        className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-3 p-4 text-left transition-colors hover:bg-[#f9f0e5] sm:grid-cols-[auto_1fr_auto_auto] sm:gap-x-4 sm:p-5">
        <span className="grid size-10 place-items-center rounded-xl bg-[#3d291d] text-[#f3d4a6] sm:size-12">
          <ReceiptText size={20} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block break-words font-serif text-lg leading-tight sm:text-xl">Hóa đơn #{id}</span>
          <span className="mt-1 block text-xs text-[#6d574a]">
            {[orderDate(order.paymentTime ?? order.startTime), orderPlace(order)].filter(Boolean).join(' · ')}
          </span>
        </span>
        <span className="col-start-2 row-start-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:col-start-3 sm:row-start-1 sm:justify-end">
          <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${paid(order) ? 'bg-[#e7eee0] text-[#40533c]' : 'bg-[#f3e4cc] text-[#714822]'}`}>
            {methodLabel[order.paymentMethod] || order.paymentMethod || 'Chưa ghi phương thức'}
          </span>
          <span className="whitespace-nowrap text-sm font-bold text-[#87532e]">{catalogPrice(order.finalAmount ?? order.totalAmount)}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className={`col-start-3 row-start-1 text-[#87532e] motion-safe:transition-transform sm:col-start-4 ${expanded ? 'rotate-180' : ''}`} />
      </button>

      <CustomerDisclosure id={panelId} expanded={expanded}>
      <div className="coffee-invoice-receipt">
        <header className="mb-5 border-b border-dashed border-[#d3b99a] pb-4 text-center">
          <BrandMark className="mx-auto mb-2 size-10" />
          <p className="font-serif text-xl font-semibold">{STORE_NAME}</p>
          <h2 className="mt-1 text-sm font-bold">Hóa đơn #{id}</h2>
          <dl className="mt-4 space-y-1 text-left text-sm">
            <div className="flex justify-between gap-3"><dt>Thời gian</dt><dd>{orderDate(summary.paymentTime ?? summary.startTime) || '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt>Vị trí</dt><dd className="text-right">{orderPlace(summary) || '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt>Thanh toán</dt><dd>{methodLabel[summary.paymentMethod] || summary.paymentMethod || '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt>Trạng thái</dt><dd>{paymentLabel[summary.paymentStatus ?? summary.payment_status]}</dd></div>
          </dl>
        </header>
        {loading && <LoadingState variant="inline" message="Đang tải món trong hóa đơn…" />}
        {error && <CustomerNotice type="error" message={error}>
          <button type="button" className="coffee-customer-pill mt-2" onClick={() => {
            setError(''); setAttempt((count) => count + 1);
          }}>Thử lại</button>
        </CustomerNotice>}
        {items.length > 0 && (
          <ul className="divide-y divide-[#eadfce]">
            {items.map((item, index) => {
              const name = item.productName ?? item.product?.name ?? 'Món';
              const canReview = feedbackRating == null && paid(summary) && ['SERVED', 'COMPLETED'].includes(item.status);
              return <li key={item.id ?? index} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
                <div className="min-w-[7rem] flex-1">
                  <p className="break-words text-sm font-semibold">{name}</p>
                  <p className="mt-0.5 text-xs text-[#6d574a]">
                    {[item.sizeName, `× ${item.quantity ?? 1}`, itemLabel[item.status]].filter(Boolean).join(' · ')}
                  </p>
                  {item.note && <p className="mt-1 break-words text-xs text-[#6d574a]">{item.note}</p>}
                  {item.toppings?.length > 0 && <p className="mt-1 break-words text-xs text-[#6d574a]">
                    {item.toppings.map((topping) => `${topping.toppingName} × ${topping.quantity ?? 1}`).join(' · ')}
                  </p>}
                  {item.comboItems?.length > 0 && <p className="mt-1 break-words text-xs text-[#6d574a]">
                    {item.comboItems.map((part) => `${part.productName} × ${part.quantity ?? 1}`).join(' · ')}
                  </p>}
                </div>
                <span className="text-sm font-semibold text-[#87532e]">{catalogPrice(item.totalPrice ?? Number(item.price ?? 0) * (item.quantity ?? 1))}</span>
                {canReview && <Link to={reviewLink('create', item)} className="coffee-customer-pill min-h-8! px-2.5! py-0! text-xs!">Đánh giá <ArrowUpRight size={13} aria-hidden="true" /></Link>}
              </li>;
            })}
          </ul>
        )}
        {!loading && !error && items.length === 0 && <p className="text-sm text-[#6d574a]">Hóa đơn chưa có món để hiển thị.</p>}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#eadfce] pt-4">
          <dl className="w-full space-y-1 text-sm text-[#6d574a]">
            {summary.originalTotalAmount != null && <div className="flex justify-between gap-2"><dt>Tạm tính</dt><dd>{catalogPrice(summary.originalTotalAmount)}</dd></div>}
            <div className="flex justify-between gap-2">
              <dt>Voucher</dt>
              <dd className={`text-right break-all ${voucherCode ? 'font-semibold text-[#513625]' : ''}`}>
                {voucherCode || 'Chưa áp dụng'}
              </dd>
            </div>
            {Number(summary.discountAmount) > 0 && <div className="flex justify-between gap-2">
              <dt>Giảm giá</dt><dd className="font-semibold">−{catalogPrice(summary.discountAmount)}</dd>
            </div>}
            <div className="flex justify-between gap-2 font-bold text-[#513625]"><dt>Tổng thanh toán</dt><dd>{catalogPrice(summary.finalAmount ?? summary.totalAmount)}</dd></div>
          </dl>
          {feedbackRating != null && <Link to={reviewLink('view')} className="coffee-customer-pill">
            Xem đánh giá <RatingStars value={feedbackRating} size={13} />
          </Link>}
        </div>
      </div>
      </CustomerDisclosure>
    </article>
  );
}

export default function PublicCustomerOrderPage() {
  const [params] = useSearchParams();
  const requestedId = Number(params.get('orderId'));
  const highlighted = Number.isInteger(requestedId) && requestedId > 0 && requestedId <= 2147483647 ? requestedId : undefined;
  const [filter, setFilter] = useState('ALL');
  const loadPage = useCallback((page, signal) => customerOrderApi.getMyOrders({
    page, review: filter, highlightedId: highlighted,
  }, signal), [filter, highlighted]);
  const history = useCustomerHistory(loadPage, {
    errorMessage: 'Chưa tải được lịch sử hóa đơn.',
    itemId: orderId,
  });

  return (
    <div className="coffee-customer-page coffee-page-arrival">
      <div className="coffee-customer-frame">
        <header className="coffee-customer-page-header">
          <h1 className="coffee-customer-title">Hóa đơn của tôi</h1>
        </header>
        <div className="mb-5 flex flex-wrap gap-2" aria-label="Lọc hóa đơn">
          {[['ALL', 'Tất cả'], ['UNREVIEWED', 'Chưa đánh giá'], ['REVIEWED', 'Đã đánh giá']].map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
              className="coffee-customer-pill">{label}</button>
          ))}
        </div>
        {history.loading ? <LoadingState message="Đang tải lịch sử hóa đơn…" />
          : history.items.length ? <div className="coffee-order-history-list coffee-invoice-list">
            {history.items.map((order) => <OrderHistoryCard key={orderId(order)} order={order}
              highlighted={Number(orderId(order)) === highlighted} />)}
          </div> : !history.error && (
          <div className="coffee-customer-surface grid justify-items-center gap-3 p-8 text-center">
            <ReceiptText size={26} aria-hidden="true" className="text-[#87532e]" />
            <p className="text-sm text-[#6d574a]">{filter === 'ALL' ? 'Bạn chưa có hóa đơn nào.' : 'Chưa có hóa đơn trong mục này.'}</p>
            {filter === 'ALL' && <Link to="/menu" className="coffee-customer-pill coffee-customer-primary">Xem thực đơn</Link>}
          </div>
        )}
        <CustomerHistoryControls history={history} />
      </div>
    </div>
  );
}
