import axiosClient from '../axiosClient';
import { requireId } from './staffActivityApi';
export const staffCashVoucherApi = {
  createCashVoucher: (formData) => {
    return axiosClient.post('/staff/cashier/cash-vouchers', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  getCashVouchers: ({ status = '', voucherType = '' } = {}) => {
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (voucherType) params.append('voucherType', voucherType);
    const queryString = params.toString();
    return axiosClient.get(
      `/staff/cashier/cash-vouchers${queryString ? `?${queryString}` : ''}`
    );
  },

  getCashVoucher: (voucherId, config) =>
    axiosClient.get(`/staff/cashier/cash-vouchers/${requireId(voucherId)}`, config),

  approveCashVoucher: (voucherId, approverId) => {
    const query = approverId ? `?approverId=${approverId}` : '';
    return axiosClient.put(
      `/staff/cashier/cash-vouchers/${voucherId}/approve${query}`
    );
  },

  rejectCashVoucher: (voucherId, reason, approverId) => {
    const params = new URLSearchParams();
    if (approverId) params.append('approverId', approverId);
    if (reason) params.append('reason', reason);
    const queryString = params.toString();
    return axiosClient.put(
      `/staff/cashier/cash-vouchers/${voucherId}/reject${
        queryString ? `?${queryString}` : ''
      }`
    );
  },

};
