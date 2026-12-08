import { TAKEAWAY_ORDER_STORAGE_KEY } from './takeawayConstants';

export const TAKEAWAY_ORDER_PREFIX = 'smartcoffee_takeaway_tracked_order_';

function readPreviousOrder() {
  try { return JSON.parse(localStorage.getItem(TAKEAWAY_ORDER_STORAGE_KEY)); }
  catch { return null; }
}

export function readTakeawayOrders() {
  if (typeof window === 'undefined') return [];
  try {
    const stored = [];
    for (const key of Object.keys(localStorage).filter(key => key.startsWith(TAKEAWAY_ORDER_PREFIX))) {
      try {
        const order = JSON.parse(localStorage.getItem(key));
        if (order?.id) stored.push(order);
      } catch { /* Keep the other orders if one entry is invalid. */ }
    }
    const previousOrder = readPreviousOrder();
    if (previousOrder?.id && !stored.some(order => Number(order.id) === Number(previousOrder.id))) {
      stored.push(previousOrder);
    }
    return stored.sort((first, second) => Number(second.id) - Number(first.id));
  } catch { return []; }
}

export function storeTakeawayOrder(order) {
  try {
    localStorage.setItem(`${TAKEAWAY_ORDER_PREFIX}${order.id}`, JSON.stringify(order));
    if (Number(readPreviousOrder()?.id) === Number(order.id)) {
      localStorage.removeItem(TAKEAWAY_ORDER_STORAGE_KEY);
    }
  } catch { /* The order stays available in this tab. */ }
}

export function forgetTakeawayOrder(id) {
  try {
    if (Number(readPreviousOrder()?.id) === Number(id)) {
      localStorage.removeItem(TAKEAWAY_ORDER_STORAGE_KEY);
    }
    localStorage.removeItem(`${TAKEAWAY_ORDER_PREFIX}${id}`);
  } catch { /* Storage unavailable. */ }
}

export function getTakeawayStage(order) {
  const items = order?.items || [];
  const active = items.filter(item => item.status !== 'CANCELLED');
  if (['CANCELLED', 'FAILED'].includes(order?.paymentStatus)
      || (order && order.paymentStatus !== 'PAID' && !active.length && (Array.isArray(order.items) || order.cancelledItems?.length))) return 'CANCELLED';
  if (order?.paymentStatus === 'PAID') {
    if (active.length && active.every(item => item.status === 'SERVED')) return 'SERVED';
    if (active.length && active.every(item => ['COMPLETED', 'SERVED'].includes(item.status))) return 'READY';
    if (active.some(item => item.status === 'PREPARING')) return 'PREPARING';
    return 'PAID';
  }
  if (order?.paypalPending) return 'WAITING_PAYPAL';
  if (order?.paymentMethod === 'CASH') return 'WAITING_CASH';
  return 'SUBMITTED';
}

export const TAKEAWAY_STAGE_LABELS = {
  SUBMITTED: 'Đã gửi quán · Chờ thanh toán',
  WAITING_CASH: 'Chờ thu tiền mặt tại quầy',
  WAITING_PAYPAL: 'Chờ thanh toán PayPal',
  PAID: 'Đã thanh toán · Chờ pha chế',
  PREPARING: 'Đang pha chế',
  READY: 'Pha chế xong · Chờ giao món',
  SERVED: 'Đã giao món',
  CANCELLED: 'Đã hủy',
};
