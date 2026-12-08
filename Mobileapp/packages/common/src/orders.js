export const activeSource = (source) => ['ORDER_TABLE', 'ORDER_DETAIL'].includes(source) ? source : null;
export const orderId = (order) => order?.orderId ?? order?.id;
export const itemId = (item) => item?.itemId ?? item?.id;
export const isPaid = (order) => ['PAID', 'PAID_ADVANCE', 'FULLY_PAID'].includes(order?.paymentStatus);
export const hasOrderItems = (order) => (order?.items ?? order?.orderItems ?? []).some((item) =>
  Number(item.quantity) > 0 && !['CANCELLED', 'IN_CART'].includes(item.status));
export const isPositiveWhole = (value) => /^\d+$/.test(String(value)) &&
  Number.isSafeInteger(Number(value)) && Number(value) > 0 && Number(value) <= 2147483647;

export function tableFromQr(value) {
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol)) return null;
    const match = /^\/order\/table\/(\d+)\/?$/.exec(url.pathname);
    return match && isPositiveWhole(match[1]) ? Number(match[1]) : null;
  } catch {
    return null;
  }
}

export function orderLines(draft) {
  return draft.map((line) => ({
    productId: line.productId, comboId: line.comboId, quantity: line.quantity,
    sizeName: line.sizeName, note: line.note,
    toppings: line.toppings.map(({ toppingId, quantity }) => ({ toppingId, quantity })),
  }));
}

export function takeawayHeaders(accessToken) {
  return accessToken ? { 'X-Takeaway-Token': accessToken } : {};
}

export function bookingSlot(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const utcDate = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(utcDate.getTime()) || utcDate.toISOString().slice(0, 10) !== date) return null;
  return date + 'T' + time + ':00';
}

export function shopDate(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

export function paypalUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password &&
      ['www.paypal.com', 'www.sandbox.paypal.com'].includes(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

export function checkCustomerPayPal(api, checkout, headers = {}) {
  const { orderId: id, paypalOrderId } = checkout ?? {};
  if (!isPositiveWhole(id) || typeof paypalOrderId !== 'string' || !paypalOrderId.trim()) {
    throw new Error('Thiếu mã giao dịch PayPal. Vui lòng mở lại thanh toán từ đơn.');
  }
  return api('/public/paypal/check/' + id, {
    method: 'POST',
    headers: { ...headers, 'X-PayPal-Order-Id': paypalOrderId },
  });
}
