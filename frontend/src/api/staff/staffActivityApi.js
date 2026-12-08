import axiosClient from '../axiosClient';
const base = '/staff/common/activity';
export const requireSource = (source) => { if (!['ORDER_TABLE','ORDER_DETAIL'].includes(source)) throw new Error('Thiếu nguồn bill. Hãy tải lại dữ liệu.'); return source; };
export const requireId = (id) => { const n = Number(id); if (!Number.isSafeInteger(n) || n <= 0) throw new Error('ID không hợp lệ. Hãy tải lại dữ liệu.'); return n; };
export const staffActivityApi = {
  createTableOrder: (tableId,payload) => axiosClient.post(`${base}/tables/${requireId(tableId)}/orders`,payload),
  createTakeawayOrder: payload => axiosClient.post(`${base}/orders/takeaway`,payload),
  appendTakeawayItems: (id, source, items) => axiosClient.post(`${base}/orders/takeaway/${requireId(id)}/items`,
    { items }, { params: { source: requireSource(source) } }),
  requestCash: (tableId,id,source,acknowledge=false) => axiosClient.post(`${base}/tables/${requireId(tableId)}/orders/${requireId(id)}/request-cash`,null,{params:{source:requireSource(source),acknowledge}}),
  cancelCash: (tableId, id) => axiosClient.delete(`${base}/tables/${requireId(tableId)}/orders/${requireId(id)}/request-cash`),
  getTakeawayOrders: () => axiosClient.get(`${base}/orders/takeaway`),
  confirmItems: (orderId, source, itemIds) => axiosClient.put(`${base}/orders/${requireId(orderId)}/confirm-items`, {
    source: requireSource(source),
    itemIds: itemIds.map(requireId),
  }),
  confirmTakeaway: (id, source) => axiosClient.put(`${base}/orders/${requireId(id)}/confirm-takeaway`, null, { params: { source: requireSource(source) } }),
  completeTakeaway: (id,source) => axiosClient.put(`${base}/orders/${requireId(id)}/complete-takeaway`,null,{params:{source:requireSource(source)}}),
  assignCustomer: (tableId,customer) => axiosClient.put(`${base}/tables/${requireId(tableId)}/assign-customer`,null,{params:typeof customer==='object'?customer:{customerId:requireId(customer)}}),
  applyVoucher: (id,source,voucherCode) => axiosClient.put(`${base}/orders/${requireId(id)}/voucher`,null,{params:{source:requireSource(source),voucherCode}}),
  getVoucherOptionsForOrder: (id, source) => axiosClient.get(`${base}/orders/${requireId(id)}/voucher`, { params: { source: requireSource(source) } }),
  getVoucherOptionsForCustomer: (customerId) => axiosClient.get(`${base}/vouchers`, { params: customerId ? { customerId: requireId(customerId) } : {} }),
  cancelItem: (id,source,reason) => axiosClient.delete(`${base}/items/${requireId(id)}`,{params:{source:requireSource(source),reason}}),
  updateItem: (id, source, changes) => axiosClient.patch(`${base}/items/${requireId(id)}`, changes, { params: { source: requireSource(source) } }),
  acknowledgeCall: tableId => axiosClient.post(`${base}/tables/${requireId(tableId)}/acknowledge-call`),
  getPendingCalls: () => axiosClient.get(`${base}/tables/calls`),
};
