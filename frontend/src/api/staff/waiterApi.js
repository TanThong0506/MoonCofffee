import axiosClient from '../axiosClient';
import {getFallbackWaiterId} from './staffApiUtils';
import {staffActivityApi} from './staffActivityApi';
export const waiterApi = {
  // 1. Lấy sơ đồ bàn toàn quán (kèm bookingInfo, toàn bộ bills trong phiên & cờ canRelease)
  getTableMap: (waiterId) => {
    const id = typeof waiterId === 'object' ? getFallbackWaiterId() : waiterId;
    return axiosClient.get(`/staff/waiter/tables/map?waiterId=${id}`);
  },

  // 1.5. Xem chi tiết 1 bàn và toàn bộ hóa đơn trong phiên
  getTableDetail: (tableId, waiterId) => {
    const id = typeof waiterId === 'object' ? getFallbackWaiterId() : waiterId;
    return axiosClient.get(`/staff/waiter/tables/${tableId}?waiterId=${id}`);
  },

  orderForTable: (tableId, arg2, arg3) => staffActivityApi.createTableOrder(tableId, typeof arg2 === 'object' ? arg2 : arg3),
  orderForTakeaway: (arg1, arg2) => staffActivityApi.createTakeawayOrder(typeof arg1 === 'object' ? arg1 : arg2),
  getTakeawayOrders: () => staffActivityApi.getTakeawayOrders(),
  completeTakeawayOrder: (orderId, waiterId, source) => staffActivityApi.completeTakeaway(orderId, source),
  // 4. Xác nhận bưng món (COMPLETED -> SERVED)
  serveItem: (itemId, arg2, arg3) => {
    const isArg2Source =
      typeof arg2 === 'string' &&
      (arg2 === 'ORDER_TABLE' || arg2 === 'ORDER_DETAIL');
    const rawWaiterId = isArg2Source ? arg3 : arg2;
    const source = isArg2Source
      ? arg2
      : typeof arg3 === 'string'
      ? arg3
      : null;
    const id =
      rawWaiterId && typeof rawWaiterId !== 'object'
        ? rawWaiterId
        : getFallbackWaiterId();

    const query = source
      ? `waiterId=${id}&source=${encodeURIComponent(source)}`
      : `waiterId=${id}`;

    return axiosClient.put(`/staff/waiter/items/${itemId}/serve?${query}`);
  },

  cancelItem: (itemId, source, reason) => staffActivityApi.cancelItem(itemId, source, reason),

  // 5. Gọi Thu ngân tính tiền
  requestPayment: (tableId, orderId, waiterId) => {
    const id = typeof waiterId === 'object' ? getFallbackWaiterId() : waiterId;
    return axiosClient.post(
      `/staff/waiter/tables/${tableId}/orders/${orderId}/request-payment?waiterId=${id}`
    );
  },

  // 6. Giải phóng bàn (Đưa bàn về EMPTY)
  releaseTable: (tableId, waiterId) => {
    const id = typeof waiterId === 'object' ? getFallbackWaiterId() : waiterId;
    return axiosClient.put(
      `/staff/waiter/tables/${tableId}/release?waiterId=${id}`
    );
  },

  // 7.1. Lấy danh sách đặt bàn hôm nay & sắp tới
  getUpcomingBookings: (waiterId) => {
    const id = typeof waiterId === 'object' ? getFallbackWaiterId() : waiterId;
    return axiosClient.get(`/staff/waiter/bookings/upcoming?waiterId=${id}`);
  },

  // 7.2. Xác nhận khách đặt bàn đã đến quán theo bookingId (hỗ trợ đổi bàn trống nếu cần)
  checkInGroup: (bookingId) => axiosClient.post(`/staff/waiter/bookings/${bookingId}/check-in-group`),

  checkInBooking: (bookingId, waiterId, overrideTableId = null) => {
    const id = typeof waiterId === 'object' ? getFallbackWaiterId() : waiterId;
    const overrideParam = overrideTableId
      ? `&overrideTableId=${overrideTableId}`
      : '';
    return axiosClient.post(
      `/staff/waiter/bookings/${bookingId}/check-in?waiterId=${id}${overrideParam}`
    );
  },

  // 7.3. Check-in nhanh trực tiếp tại bàn đang trạng thái Đã đặt (RESERVED)
  checkInBookingAtTable: (tableId, waiterId) => {
    const id = typeof waiterId === 'object' ? getFallbackWaiterId() : waiterId;
    return axiosClient.post(
      `/staff/waiter/tables/${tableId}/check-in-booking?waiterId=${id}`
    );
  },

  assignCustomerToTable: (tableId, customerId) => staffActivityApi.assignCustomer(tableId, customerId),
  applyVoucherToTable: (tableId, voucherCode, waiterId, bill) => staffActivityApi.applyVoucher(bill?.orderId, bill?.source, voucherCode),
  acknowledgeTableCall: (tableId) => staffActivityApi.acknowledgeCall(tableId),
  transferTable: (fromTableId, toTableId, waiterId) => axiosClient.put(`/staff/waiter/tables/${fromTableId}/transfer/${toTableId}`, null, {params:{waiterId}}),
};
