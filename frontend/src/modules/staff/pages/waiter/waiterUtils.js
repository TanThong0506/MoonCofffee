import { isPaidStatus } from '../../../../api/paymentStatus';

export { getApiErrorMessage as extractErrorMessage } from '../../../../api/apiErrors';


export { resolveWsEndpoint } from '../../../../api/serverUrls';


export const formatDateTimeShort = (timeStr) => {
  if (!timeStr) return '';
  try {
    const d = new Date(timeStr);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

export const formatDateFullShort = (timeStr) => {
  if (!timeStr) return '';
  try {
    const d = new Date(timeStr);
    if (Number.isNaN(d.getTime())) return '';
    const time = d.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const date = d.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
    });
    return `${time} (${date})`;
  } catch {
    return '';
  }
};

export const resolveAuthenticatedStaffId = () => {
  const storageKeys = ['user_info', 'user', 'auth_user', 'admin_info'];
  for (const key of storageKeys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const id =
        parsed?.id ||
        parsed?.userId ||
        parsed?.staffId ||
        parsed?.user?.id ||
        parsed?.user?.userId;
      if (id) return id;
    } catch {
      // Bỏ qua key lỗi định dạng
    }
  }
  return null;
};

export const UNSERVED_STATUSES = ['AWAITING_CONFIRMATION', 'PENDING', 'PREPARING', 'COMPLETED'];

export const normalizeTableData = (t, prevSelected = null) => {
  const id = t.id ?? t.tableId;
  const status = t.status || t.tableStatus || 'EMPTY';
  const rawItems = Array.isArray(t.items)
    ? t.items
    : Array.isArray(t.orderDetails)
    ? t.orderDetails
    : Array.isArray(t.orderItems)
    ? t.orderItems
    : [];

  const bInfo = t.bookingInfo || t.booking || null;

  let bills = Array.isArray(t.bills)
    ? t.bills.map((b, bIdx) => ({
        orderId: b.orderId ?? b.id,
        source: b.source,
        orderType: b.orderType || 'DINE_IN',
        waiterId: b.waiterId ?? null,
        waiterName: b.waiterName || null,
        paymentStatus: String(b.paymentStatus || 'UNPAID').toUpperCase(),
        paymentMethod: b.paymentMethod || null,
        cashRequested: b.cashRequested ?? (status === 'PAYMENT_REQUESTED' && b.paymentMethod === 'CASH'),
        paypalPending: b.paypalPending ?? false,
        paypalOrderId: b.paypalOrderId,
        originalTotalAmount: Number(b.originalTotalAmount ?? b.totalAmount ?? 0),
        discountAmount: Number(b.discountAmount ?? 0),
        totalAmount: Number(b.totalAmount ?? b.finalAmount ?? 0),
        startTime: b.startTime || null,
        paymentTime: b.paymentTime || null,
        unservedCount: Number(
          b.unservedCount ??
            (Array.isArray(b.items)
              ? b.items.filter((i) => UNSERVED_STATUSES.includes(i.status))
                  .length
              : 0)
        ),
        items: Array.isArray(b.items) ? b.items : [],
      }))
    : [];

  if (
    bills.length === 0 &&
    rawItems.length > 0 &&
    status !== 'EMPTY' &&
    status !== 'RESERVED'
  ) {
    const fallbackStatus = String(t.paymentStatus || 'UNPAID').toUpperCase();
    bills = [
      {
        orderId: t.activeOrderId || t.orderId || 0,
        source: t.source,
        orderType: 'DINE_IN',
        waiterId: t.waiterId ?? null,
        waiterName: t.waiterName || null,
        paymentStatus: fallbackStatus,
        paymentMethod: null,
        originalTotalAmount: Number(t.totalAmount || t.totalPrice || 0),
        discountAmount: 0,
        totalAmount: Number(t.totalAmount || t.totalPrice || 0),
        startTime: t.sessionStartTime || null,
        paymentTime: null,
        unservedCount: rawItems.filter((i) =>
          UNSERVED_STATUSES.includes(i.status)
        ).length,
        items: rawItems,
      },
    ];
  }

  const unpaidBillsCount =
    typeof t.unpaidBillsCount === 'number'
      ? t.unpaidBillsCount
      : bills.filter((b) => !isPaidStatus(b.paymentStatus)).length;

  const unservedItemsCount =
    typeof t.unservedItemsCount === 'number'
      ? t.unservedItemsCount
      : status === 'RESERVED'
      ? 0
      : rawItems.filter((i) => UNSERVED_STATUSES.includes(i.status)).length;

  const totalBillsCount =
    Array.isArray(t.bills) ? bills.filter((b) => isPaidStatus(b.paymentStatus)).length : (t.totalBillsCount ?? 0);

  const paidAmount = Number(
    t.paidAmount ??
      bills
        .filter((b) => isPaidStatus(b.paymentStatus))
        .reduce((sum, b) => sum + Number(b.totalAmount || 0), 0)
  );

  const unpaidAmount = Number(
    t.unpaidAmount ??
      bills
        .filter((b) => !isPaidStatus(b.paymentStatus))
        .reduce((sum, b) => sum + Number(b.totalAmount || 0), 0)
  );

  const sessionTotalAmount = Number(
    t.sessionTotalAmount ?? paidAmount + unpaidAmount
  );

  const canRelease =
    typeof t.canRelease === 'boolean'
      ? t.canRelease
      : status === 'EMPTY' ||
        (status !== 'RESERVED' &&
          unpaidBillsCount === 0 &&
          unservedItemsCount === 0);

  let releaseBlockReason = t.releaseBlockReason || null;
  if (!canRelease && !releaseBlockReason) {
    if (status === 'RESERVED') {
      releaseBlockReason = 'Bàn đang giữ chỗ cho khách đặt trước.';
    } else if (unpaidBillsCount > 0 && unservedItemsCount > 0) {
      releaseBlockReason = `Không thể dọn bàn! Còn ${unpaidBillsCount} đơn chưa thanh toán và ${unservedItemsCount} món chưa giao xong.`;
    } else if (unpaidBillsCount > 0) {
      releaseBlockReason = `Không thể dọn bàn! Bàn vẫn còn ${unpaidBillsCount} đơn chưa thanh toán.`;
    } else if (unservedItemsCount > 0) {
      releaseBlockReason = `Không thể dọn bàn! Hóa đơn đã thanh toán nhưng vẫn còn ${unservedItemsCount} món chưa giao cho khách.`;
    }
  }

  const keepSessionInfo =
    prevSelected &&
    prevSelected.id === id &&
    ['IN_USE', 'OCCUPIED', 'SERVED', 'PAYMENT_REQUESTED'].includes(status);

  const unpaidBill = bills.find((b) => !isPaidStatus(b.paymentStatus));
  const billWithWaiter = bills.find((b) => b.waiterName || b.waiterId);

  return {
    id,
    name: t.name || t.tableName || `Bàn ${id}`,
    areaName: t.areaName || t.zone || prevSelected?.areaName || '',
    status,
    sessionStartTime: t.sessionStartTime || null,
    paymentStatus: t.paymentStatus || bInfo?.paymentStatus || null,
    activeOrderId: unpaidBill?.orderId || t.activeOrderId || t.orderId || null,

    waiterId:
      t.waiterId ??
      unpaidBill?.waiterId ??
      billWithWaiter?.waiterId ??
      (keepSessionInfo ? prevSelected.waiterId : null),
    waiterName:
      t.waiterName ||
      unpaidBill?.waiterName ||
      billWithWaiter?.waiterName ||
      (keepSessionInfo ? prevSelected.waiterName : null),

    bookingInfo: bInfo,
    activeBookingId:
      bInfo?.bookingId || t.activeBookingId || t.bookingId || bInfo?.id || null,
    bookingTime: bInfo?.bookingTime || t.bookingTime || null,
    bookingHoldUntilTime: bInfo?.holdUntilTime || null,
    bookingNumberOfPeople: bInfo?.numberOfPeople || null,
    bookingCustomerName:
      bInfo?.customerName || t.bookingCustomerName || null,
    bookingCustomerPhone:
      bInfo?.customerPhone || t.bookingCustomerPhone || null,
    bookingPaymentMethod: bInfo?.paymentMethod || null,
    bookingPaymentStatus: bInfo?.paymentStatus || null,
    bookingNote: bInfo?.note || null,
    bookingHasPreOrder: Boolean(
      bInfo?.hasPreOrder ||
        (Array.isArray(bInfo?.preOrderItems) && bInfo.preOrderItems.length > 0)
    ),
    bookingFinalAmount: Number(bInfo?.finalAmount ?? 0),
    bookingPreOrderItems: Array.isArray(bInfo?.preOrderItems)
      ? bInfo.preOrderItems
      : [],

    totalAmount: Number(t.totalAmount ?? t.totalPrice ?? unpaidAmount ?? 0),
    sessionTotalAmount,
    paidAmount,
    unpaidAmount,
    totalBillsCount,
    unpaidBillsCount,
    unservedItemsCount,
    canRelease,
    releaseBlockReason,
    bills,
    items: rawItems,
    voucherCode:
      t.voucherCode ||
      t.voucher?.code ||
      (keepSessionInfo ? prevSelected.voucherCode : null),
    customerId:
      t.customerId ||
      bInfo?.customerId ||
      t.customer?.id ||
      t.userId ||
      (keepSessionInfo ? prevSelected.customerId : null),
    customerName:
      t.customerName ||
      bInfo?.customerName ||
      t.customer?.fullName ||
      t.customer?.name ||
      (keepSessionInfo ? prevSelected.customerName : null),
    customerPhone:
      t.customerPhone ||
      bInfo?.customerPhone ||
      t.customer?.phone ||
      t.customer?.phoneNumber ||
      (keepSessionInfo ? prevSelected.customerPhone : null),
    customerEmail:
      t.customerEmail ||
      t.customer?.email ||
      (keepSessionInfo ? prevSelected.customerEmail : null),
  };
};
