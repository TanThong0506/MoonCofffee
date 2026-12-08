import axiosClient from '../axiosClient';
import { takeawayAccessHeaders } from './takeawayOrderApi';

export const publicPaymentApi = {
  // 5. Khách gửi yêu cầu tính tiền tại bàn (CASH hoặc PAYPAL)
  requestPayment: (
    tableId,
    paymentMethod = 'CASH',
    email = null,
    returnUrl = typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : null,
    bill = null
  ) => {
    const params = { paymentMethod };
    if (bill?.source && (bill.orderId ?? bill.id)) {
      params.orderId = bill.orderId ?? bill.id;
      params.source = bill.source;
    }
    if (email && typeof email === 'string' && email.trim() !== '') {
      params.email = email.trim();
    }
    if (paymentMethod === 'PAYPAL' && returnUrl) {
      params.returnUrl = returnUrl;
    }
    return axiosClient.post(
      `/public/orders/table/${tableId}/request-payment`,
      null,
      { params }
    );
  },

  // 5B. Hủy yêu cầu thanh toán để quay lại cập nhật giỏ hàng
  cancelPaymentRequest: (tableId, orderId) =>
    axiosClient.post(`/public/orders/table/${tableId}/cancel-payment`, null, { params: { orderId } }),

  // 11. Tạo mã QR PayPal cho đơn hàng (dùng sau khi gọi placeTakeawayOrder trả về data.id)
  createPayPalQr: (
    orderId,
    returnUrl = typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : null
  ) =>
    axiosClient.post(`/public/paypal/create-qr/${Number(orderId)}`, null, {
      params: returnUrl ? { returnUrl } : {},
      headers: takeawayAccessHeaders(orderId),
    }),

  // Chi goi khi khach chu dong yeu cau huy. Dong modal KHONG phai huy giao dich.
  cancelPayPalDraft: (orderId, token = null, keepTakeaway = false) =>
    axiosClient.delete(`/public/paypal/cancel-draft/${Number(orderId)}`, {
      params: { ...(token ? { token } : {}), ...(keepTakeaway ? { keepTakeaway: true } : {}) },
      headers: takeawayAccessHeaders(orderId),
    }),

  // Kiem tra hoa don OrderDetail. Response: { status, data: { paymentStatus, ... } }.
  getOrderById: (orderId) =>
    axiosClient.get(`/public/orders/${Number(orderId)}`, { headers: takeawayAccessHeaders(orderId) }),
};

export default publicPaymentApi;
