import axiosClient from '../axiosClient';
import { normalizeOrderItemsPayload, normalizeToppingsPayload } from './orderPayload';

export const dineInOrderApi = {
  // 0. Lấy thông tin bàn & khu vực (Dùng ngay khi khách quét QR)
  getTableInfo: (tableId) =>
    axiosClient.get(`/public/orders/table/${tableId}/info`),

  // 1. Đặt món tại bàn (Dine-in - Quét QR / Nhân viên gọi món, hỗ trợ cả Món lẻ & Combo)
  placeOrder: (payload, email = null) => {
    const cleanPayload = {
      tableId: payload?.tableId ? Number(payload.tableId) : null,
      customerEmail: payload?.customerEmail || null,
      ...(payload?.customerPhone
        ? { customerPhone: String(payload.customerPhone).trim() }
        : {}),
      items: normalizeOrderItemsPayload(payload?.items),
    };

    const params = {};
    if (email && typeof email === 'string' && email.trim() !== '') {
      params.email = email.trim();
    }

    return axiosClient.post('/public/orders/table', cleanPayload, { params });
  },

  // 2B. Thêm topping vào món đã đặt (chỉ khi món lẻ đang ở trạng thái PENDING)
  addToppingsToOrderItem: (orderItemId, toppings = []) =>
    axiosClient.post(
      `/public/orders/items/${orderItemId}/toppings`,
      normalizeToppingsPayload(toppings)
    ),

  // 3. Hủy món/combo đã đặt khi đang ở trạng thái PENDING
  cancelOrderItem: (orderItemId) => {
    if (!orderItemId || Number.isNaN(Number(orderItemId))) {
      return Promise.reject(
        new Error('Món chưa được lưu trên hệ thống, chỉ cần xóa ở giỏ hàng tạm.')
      );
    }
    return axiosClient.delete(`/public/orders/items/${orderItemId}`);
  },

  // 4. Khách gọi nhân viên phục vụ tại bàn
  callStaff: (tableId, message = '') =>
    axiosClient.post(`/public/orders/table/${tableId}/call-staff`, null, {
      params: message ? { message } : {},
    }),

  // 5C. Yêu cầu nhân viên in hóa đơn (in 1 bill cụ thể hoặc in gộp tất cả bill trong phiên)
  requestPrintReceipt: (tableId, orderId = null, printAll = false) =>
    axiosClient.post(`/public/orders/table/${tableId}/print-receipt`, null, {
      params: {
        ...(orderId ? { orderId: Number(orderId) } : {}),
        ...(printAll ? { printAll: true } : {}),
      },
    }),

  // Toan bo bill trong phien.
  getSessionBillsOfTable: (tableId) =>
    axiosClient.get(`/public/orders/table/${tableId}/session-bills`),

  // 6. Lấy đơn hiện tại của bàn theo tableId
  getCurrentTableOrder: (tableId) =>
    axiosClient.get(`/public/orders/table/${tableId}/current`),

  // 8. Tìm kiếm khách hàng theo SĐT hoặc Email
  searchCustomers: (keyword) =>
    axiosClient.get('/public/orders/customers/search', {
      params: { keyword: keyword.trim() },
    }),

  // 8B. Gán khách hàng vào đơn đang mở của bàn
  assignCustomerToTable: (tableId, customerId) =>
    axiosClient.put(`/public/orders/table/${tableId}/assign-customer`, null, {
      params: { customerId: Number(customerId) },
    }),
};

export default dineInOrderApi;
