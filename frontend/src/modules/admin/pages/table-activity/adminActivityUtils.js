import { formatVND as formatMoneyVnd } from '../../../../utils/money';
export { getApiErrorMessage as extractErrorMessage } from '../../../../api/apiErrors';
import { DEFAULT_IMAGE as LOCAL_IMAGE } from '../../../../components/imageDelivery';
import { isPaidStatus } from '../../../../api/paymentStatus';


export const DEFAULT_PRODUCT_IMAGE =
  LOCAL_IMAGE;

export const getCurrentStaffId = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem('user_info') || localStorage.getItem('user') || 'null');
    const id = Number(parsed?.id ?? parsed?.userId ?? parsed?.staffId ?? parsed?.user?.id ?? parsed?.user?.userId);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch { return null; }
};

export const getLocalYYYYMMDD = (dateStr) => {
  const d = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const unwrap = (res) => res?.data?.data ?? res?.data ?? res?.result ?? res;

export const extractArray = (res) => {
  const data = unwrap(res);
  return Array.isArray(data) ? data : [];
};


export const formatVND = (val) => formatMoneyVnd(Number(val || 0));

export const formatTime = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const formatDateTime = (dateStr) => {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}/${d.getFullYear()} ${formatTime(dateStr)}`;
};

export { isPaidStatus };

export function isActiveTakeaway(order) {
  return !(isPaidStatus(order.paymentStatus) && order.items?.length > 0
    && order.items.every((item) => ['SERVED', 'CANCELLED'].includes(item.status)));
}

export const UNSERVED_STATUSES = ['AWAITING_CONFIRMATION', 'PENDING', 'PREPARING', 'COMPLETED'];

export const getProductSizes = (item) => {
  if (!item) return [];
  const raw = item.sizes || item.productSizes || item.variants || [];
  return Array.isArray(raw) ? raw : [];
};

export const normalizeProductItem = (item) => {
  const sizes = getProductSizes(item).map((sz, idx) => ({
    ...sz,
    id: sz.id ?? idx,
    sizeName: sz.sizeName || sz.name || 'Tiêu chuẩn',
    price: Number(sz.price ?? item.price ?? 0),
    isAvailable: sz.isAvailable ?? true,
  }));
  const firstAvailSize = sizes.find((s) => s.isAvailable !== false) || sizes[0];
  return {
    ...item,
    id: item.id ?? item.productId,
    name: item.name || item.productName || 'Sản phẩm',
    price: Number(firstAvailSize?.price ?? item.price ?? 0),
    imageUrl: item.imageUrl || firstAvailSize?.imageUrl || '',
    sizes,
  };
};

export const normalizeComboItem = (combo) => {
  const id = combo.comboId ?? combo.id;
  const price = Number(combo.price ?? combo.comboPrice ?? 0);
  const originalPrice = Number(combo.originalPrice ?? 0);
  const comboItems = Array.isArray(combo.comboItems)
    ? combo.comboItems
    : Array.isArray(combo.items)
    ? combo.items
    : [];
  return {
    ...combo,
    id,
    comboId: id,
    name: combo.name || 'Combo ưu đãi',
    price,
    originalPrice,
    discountPercent: Number(combo.discountPercent || 0),
    imageUrl: combo.imageUrl || '',
    comboItems,
  };
};

export const TABLE_STATUS_LABEL = {
  EMPTY: {
    text: 'BÀN TRỐNG',
    shortText: 'Bàn trống',
    dot: 'bg-emerald-400',
    pillActive: 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-lg shadow-emerald-500/10',
    badge: 'border-emerald-500/40 text-emerald-300 bg-emerald-500/15',
    cardBorder: 'border-slate-700/90 hover:border-emerald-400/70',
    head: 'bg-emerald-500/10',
    icon: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  OCCUPIED: {
    text: 'ĐANG PHỤC VỤ',
    shortText: 'Đang phục vụ',
    dot: 'bg-rose-400',
    pillActive: 'bg-rose-500/20 border-rose-400 text-rose-200 shadow-lg shadow-rose-500/10',
    badge: 'border-rose-500/40 text-rose-300 bg-rose-500/15',
    cardBorder: 'border-rose-500/35 hover:border-rose-400',
    head: 'bg-rose-500/10',
    icon: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  PAYMENT_REQUESTED: {
    text: 'CHỜ THANH TOÁN',
    shortText: 'Chờ thanh toán',
    dot: 'bg-amber-400',
    pillActive: 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-lg shadow-amber-500/10',
    badge: 'border-amber-400/50 text-amber-200 bg-amber-500/20',
    cardBorder: 'border-amber-500/50 hover:border-amber-400',
    head: 'bg-amber-500/15',
    icon: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  RESERVED: {
    text: 'ĐÃ ĐẶT TRƯỚC',
    shortText: 'Đã đặt trước',
    dot: 'bg-sky-400',
    pillActive: 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-lg shadow-sky-500/10',
    badge: 'border-sky-500/40 text-sky-300 bg-sky-500/15',
    cardBorder: 'border-sky-500/35 hover:border-sky-400',
    head: 'bg-sky-500/10',
    icon: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  OUT_OF_SERVICE: {
    text: 'NGƯNG PHỤC VỤ',
    shortText: 'Ngưng phục vụ',
    dot: 'bg-slate-400',
    pillActive: 'bg-slate-700/70 border-slate-400 text-slate-100',
    badge: 'border-slate-600 text-slate-300 bg-slate-800',
    cardBorder: 'border-slate-800 opacity-75',
    head: 'bg-slate-800/60',
    icon: 'bg-slate-800 text-slate-400 border-slate-700',
  },
};

export const ITEM_STATUS_BADGE = {
  AWAITING_CONFIRMATION: { label: 'Chờ phục vụ xác nhận', cls: 'bg-amber-500/20 text-amber-200 border border-amber-400/40' },
  PENDING: { label: 'Chờ pha', cls: 'bg-amber-500/20 text-amber-200 border border-amber-400/40' },
  PREPARING: { label: 'Đang làm', cls: 'bg-sky-500/20 text-sky-200 border border-sky-400/40' },
  COMPLETED: { label: 'Xong • Chờ bưng', cls: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40' },
  SERVED: { label: 'Đã bưng', cls: 'bg-slate-800 text-slate-300 border border-slate-600' },
  IN_CART: { label: 'Khách đang chọn', cls: 'bg-purple-500/20 text-purple-200 border border-purple-400/40' },
  CANCELLED: { label: 'Đã hủy', cls: 'bg-rose-500/20 text-rose-300 line-through border border-rose-500/30' },
};

export const CASH_QUICK_AMOUNTS = [50000, 100000, 200000, 500000];

export const billKey = (bill) => `${bill.source}-${bill.orderId}`;

export const activityButton = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm font-semibold text-slate-200 transition hover:bg-slate-800 disabled:opacity-50';
export const primaryActivityButton = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50';

export const normalizeTableRecord = (t, fallbackArea = '') => {
  const id = t.id ?? t.tableId;
  const rawStatus = String(t.status || t.tableStatus || 'EMPTY').toUpperCase();
  const status =
    rawStatus === 'IN_USE' || rawStatus === 'SERVED'
      ? 'OCCUPIED'
      : rawStatus === 'BILLING'
      ? 'PAYMENT_REQUESTED'
      : rawStatus;

  const rawItems = Array.isArray(t.items)
    ? t.items
    : Array.isArray(t.orderDetails)
    ? t.orderDetails
    : [];

  const bills = Array.isArray(t.bills)
    ? t.bills.map((b) => ({
        orderId: b.orderId ?? b.id ?? null,
        source: b.source || null,
        orderType: b.orderType || 'DINE_IN',
        customerId: b.customerId ?? null,
        customerName: b.customerName || null,
        voucherCode: b.voucherCode || null,
        paypalPending: Boolean(b.paypalPending),
        paypalOrderId: b.paypalOrderId ?? null,
        waiterId: b.waiterId ?? null,
        waiterName: b.waiterName || null,
        paymentStatus: String(b.paymentStatus || 'UNPAID').toUpperCase(),
        paymentMethod: b.paymentMethod || null,
        cashRequested: b.cashRequested ?? (status === 'PAYMENT_REQUESTED' && b.paymentMethod === 'CASH'),
        originalTotalAmount: Number(b.originalTotalAmount ?? b.totalAmount ?? 0),
        discountAmount: Number(b.discountAmount ?? 0),
        totalAmount: Number(b.totalAmount ?? b.finalAmount ?? 0),
        startTime: b.startTime || null,
        paymentTime: b.paymentTime || null,
        unservedCount: Number(
          b.unservedCount ??
            (Array.isArray(b.items)
              ? b.items.filter((i) => UNSERVED_STATUSES.includes(i.status)).length
              : 0)
        ),
        items: Array.isArray(b.items) ? b.items : [],
      }))
    : [];

  const unpaidBillsCount =
    typeof t.unpaidBillsCount === 'number'
      ? t.unpaidBillsCount
      : bills.filter((b) => !isPaidStatus(b.paymentStatus)).length;

  const unservedItemsCount =
    typeof t.unservedItemsCount === 'number'
      ? t.unservedItemsCount
      : rawItems.filter((i) => UNSERVED_STATUSES.includes(i.status)).length;

  const paidAmount = Number(
    t.paidAmount ??
      bills
        .filter((b) => isPaidStatus(b.paymentStatus))
        .reduce((s, b) => s + Number(b.totalAmount || 0), 0)
  );
  const unpaidAmount = Number(
    t.unpaidAmount ??
      bills
        .filter((b) => !isPaidStatus(b.paymentStatus))
        .reduce((s, b) => s + Number(b.totalAmount || 0), 0)
  );
  const sessionTotalAmount = Number(t.sessionTotalAmount ?? paidAmount + unpaidAmount);

  const earliestStartTime =
    t.startTime ||
    bills
      .map((b) => b.startTime)
      .filter(Boolean)
      .sort((a, b) => new Date(a) - new Date(b))[0] ||
    null;

  const canRelease =
    typeof t.canRelease === 'boolean'
      ? t.canRelease
      : status === 'EMPTY' || (['OCCUPIED','PAYMENT_REQUESTED'].includes(status) && unpaidBillsCount === 0 && unservedItemsCount === 0 && Array.isArray(t.bills) && Array.isArray(t.items));

  return {
    ...t,
    id,
    name: t.name || t.tableName || `Bàn ${id}`,
    tableName: t.tableName || t.name || `Bàn ${id}`,
    areaName: t.areaName || fallbackArea,
    status,
    bills,
    items: rawItems,
    earliestStartTime,
    totalBillsCount: Array.isArray(t.bills) ? bills.filter((b) => isPaidStatus(b.paymentStatus)).length : (t.totalBillsCount ?? 0),
    unpaidBillsCount,
    unservedItemsCount,
    paidAmount,
    unpaidAmount,
    sessionTotalAmount,
    totalAmount: Number(t.totalAmount ?? t.totalPrice ?? unpaidAmount ?? 0),
    canRelease,
    releaseBlockReason:
      t.releaseBlockReason ||
      (!canRelease
        ? unpaidBillsCount > 0
          ? `Còn ${unpaidBillsCount} đơn chưa thanh toán.`
          : `Còn ${unservedItemsCount} món chưa bưng ra bàn.`
        : null),
  };
};
