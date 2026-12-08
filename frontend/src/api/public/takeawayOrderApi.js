import axiosClient from '../axiosClient';
import { normalizeOrderItemsPayload } from './orderPayload';

const accessKey = (orderId) => `smartcoffee_takeaway_access_${Number(orderId)}`;
const tokens = new Map();

export function saveTakeawayAccess(orderId, token) {
  if (!orderId || !token) return;
  const key = accessKey(orderId);
  tokens.set(key, token);
  try { localStorage.setItem(key, token); }
  catch { /* Keep access available in this tab. */ }
}

export function takeawayAccessHeaders(orderId) {
  const key = accessKey(orderId);
  let token = tokens.get(key);
  if (!token && typeof window !== 'undefined') {
    try { token = localStorage.getItem(key); }
    catch { /* Storage unavailable. */ }
  }
  return token ? { 'X-Takeaway-Token': token } : {};
}

export const takeawayOrderApi = {
  appendTakeawayItems: (orderId, items) => axiosClient.post(`/public/orders/takeaway/${Number(orderId)}/items`, {
    items: normalizeOrderItemsPayload(items),
  }, { headers: takeawayAccessHeaders(orderId) }),
  updateTakeawayItem: (orderId, itemId, change) => axiosClient.patch(
    `/public/orders/takeaway/${Number(orderId)}/items/${Number(itemId)}`, change, { headers: takeawayAccessHeaders(orderId) }),
  removeTakeawayItem: (orderId, itemId) => axiosClient.delete(
    `/public/orders/takeaway/${Number(orderId)}/items/${Number(itemId)}`, { headers: takeawayAccessHeaders(orderId) }),
  placeTakeawayOrder: (payload) =>
    axiosClient.post('/public/orders/takeaway', {
      ...(payload?.customerPhone
        ? { customerPhone: String(payload.customerPhone).trim() }
        : {}),
      items: normalizeOrderItemsPayload(payload?.items),
    }),
  requestTakeawayCash: (orderId) => axiosClient.post(`/public/orders/takeaway/${Number(orderId)}/request-cash`, null, {
    headers: takeawayAccessHeaders(orderId),
  }),
};

export default takeawayOrderApi;
