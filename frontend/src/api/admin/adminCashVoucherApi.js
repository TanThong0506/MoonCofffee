import { imageMultipart } from '../imageMultipart';
import axiosClient from '../axiosClient';

export const adminCashVoucherApi = {
  // Lấy danh sách phiếu thu/chi (không truyền startDate/endDate sẽ lấy tất cả)
  getAll: ({ startDate = '', endDate = '', type = '', status = '', signal } = {}) => {
    const params = {};
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    if (type && type !== 'ALL') params.type = type;
    if (status && status !== 'ALL') params.status = status;
    return axiosClient.get('/admin/cash-vouchers', { params, signal });
  },

  // Thêm mới phiếu thu/chi (JSON: { voucherType, title, amount, note })
  create: (data, receiptImage) => {
    return axiosClient.post('/admin/cash-vouchers', receiptImage ? imageMultipart(data, receiptImage, 'receiptImage') : data);
  },

  // Chỉnh sửa phiếu thu/chi
  update: (id, data, receiptImage) => {
    return axiosClient.put(`/admin/cash-vouchers/${id}`, receiptImage ? imageMultipart(data, receiptImage, 'receiptImage') : data);
  },

  // Duyệt phiếu của thu ngân
  approve: (id) => axiosClient.put(`/admin/cash-vouchers/${id}/approve`),

  // Từ chối phiếu của thu ngân
  reject: (id, reason) => {
    return axiosClient.put(`/admin/cash-vouchers/${id}/reject`, null, {
      params: { reason }
    });
  },

  // Xóa phiếu thu/chi
  delete: (id) => {
    return axiosClient.delete(`/admin/cash-vouchers/${id}`);
  }
};
