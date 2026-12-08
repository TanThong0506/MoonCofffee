import axiosClient from '../axiosClient';

export const publicVoucherApi = {
  applyVoucher: (tableId, voucherCode) =>
    axiosClient.post(`/public/orders/table/${tableId}/voucher`, null, {
      params: { voucherCode: voucherCode.trim() },
    }),
  getAvailableVouchers: (tableId) =>
    axiosClient.get(`/public/orders/table/${tableId}/available-vouchers`),
};

export default publicVoucherApi;
