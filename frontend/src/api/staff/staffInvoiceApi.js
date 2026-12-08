import axiosClient from '../axiosClient';
import {normalizeStaffId} from './staffApiUtils';
import {requireId} from './staffActivityApi';
export const staffInvoiceApi = {
  // 6.1 In lại hóa đơn theo Order ID
  getInvoice: (orderId, cashierId, source) => {
    const id = normalizeStaffId(cashierId);
    return axiosClient.get(`/staff/cashier/orders/${orderId}/invoice`, {
      params: { cashierId: id || undefined, source },
    });
  },
  getCurrentShiftInvoices: () => axiosClient.get('/staff/cashier/invoices/current-shift'),
  getInvoiceRecipient: (id) => axiosClient.get(`/staff/cashier/orders/${requireId(id)}/invoice-email`),
  sendInvoiceEmail: (id, email) => axiosClient.post(`/staff/cashier/orders/${requireId(id)}/invoice-email`, { email }),

  // 6.2 Xem toàn bộ hóa đơn trong ngày (cả PAID & UNPAID, lọc theo ngày / phương thức / trạng thái)
  getDailyInvoices: ({
    date = '',
    paymentMethod = '',
    paymentStatus = '',
    cashierId = null,
  } = {}) => {
    const id = normalizeStaffId(cashierId);
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (paymentMethod) params.append('paymentMethod', paymentMethod);
    if (paymentStatus) params.append('paymentStatus', paymentStatus);
    if (id) params.append('cashierId', id);
    const queryString = params.toString();
    return axiosClient.get(
      `/staff/cashier/invoices/daily${queryString ? `?${queryString}` : ''}`
    );
  },

};
