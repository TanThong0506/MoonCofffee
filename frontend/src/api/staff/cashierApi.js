import axiosClient from '../axiosClient';
import {normalizeStaffId,appendCustomerParams} from './staffApiUtils';
import {staffInvoiceApi} from './staffInvoiceApi';
import {staffCashVoucherApi} from './staffCashVoucherApi';
import {staffActivityApi} from './staffActivityApi';
export const cashierApi = {
  createTableOrder: staffActivityApi.createTableOrder,
  createTakeawayOrder: staffActivityApi.createTakeawayOrder,
  // 1.2 Lấy sơ đồ bàn gom nhóm theo khu vực kèm toàn bộ hóa đơn & khách hàng
  getTableMap: (cashierId) => {
    const id = normalizeStaffId(cashierId);
    const query = id ? `?cashierId=${id}` : '';
    return axiosClient.get(`/staff/cashier/table-map${query}`);
  },

  // 2. Lấy chi tiết phiên bàn (Toàn bộ hóa đơn từ lúc mở bàn + trạng thái từng món)
  getTableOrder: (tableId, cashierId) => {
    const id = normalizeStaffId(cashierId);
    const query = id ? `?cashierId=${id}` : '';
    return axiosClient.get(`/staff/cashier/tables/${tableId}/order${query}`);
  },

  // 3. Duyệt yêu cầu xem hóa đơn & lưu hóa đơn chính thức (UNPAID) + bắn socket
  acknowledgePayment: (tableId, orderId, cashierId) => {
    const id = normalizeStaffId(cashierId);
    const query = id ? `?cashierId=${id}` : '';
    if (orderId) {
      return axiosClient.post(
        `/staff/cashier/tables/${tableId}/orders/${orderId}/ack-payment${query}`
      );
    }
    return axiosClient.post(
      `/staff/cashier/tables/${tableId}/approve-invoice${query}`
    );
  },

  // 4. Áp mã Voucher
  applyVoucher: (orderId, voucherCode, cashierId) => {
    const id = normalizeStaffId(cashierId);
    const params = new URLSearchParams();
    params.append('voucherCode', voucherCode);
    if (id) params.append('cashierId', id);
    return axiosClient.post(
      `/staff/cashier/orders/${orderId}/voucher?${params.toString()}`
    );
  },

  // 5.2 Xác nhận tiền mặt trực tiếp theo bàn
  checkoutTable: (tableId, method, cashierId, customerOrEmail = '', cashReceived) => {
    const id = normalizeStaffId(cashierId);
    const params = new URLSearchParams();
    if (method !== 'CASH') return Promise.reject(new Error('PayPal phải tạo QR, không xác nhận thủ công.'));
    params.append('method', method);
    if (cashReceived != null) params.append('cashReceived', cashReceived);
    if (id) params.append('cashierId', id);
    appendCustomerParams(params, customerOrEmail);
    return axiosClient.put(
      `/staff/cashier/tables/${tableId}/checkout?${params.toString()}`
    );
  },

  ...staffInvoiceApi,
  ...staffCashVoucherApi,
};
