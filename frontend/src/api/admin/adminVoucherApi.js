import axiosClient from '../axiosClient';

export const adminVoucherApi = {
  // ==========================================
  // 1. QUẢN LÝ VOUCHER (/api/v1/admin/vouchers)
  // ==========================================
  getAllVouchers: () => {
    return axiosClient.get('/admin/vouchers');
  },
  getVoucherProducts: () => axiosClient.get('/admin/vouchers/products'),

  createVoucher: (voucherData) => {
    return axiosClient.post('/admin/vouchers', voucherData);
  },

  updateVoucher: (id, voucherData) => {
    return axiosClient.put(`/admin/vouchers/${id}`, voucherData);
  },

  deleteVoucher: (id) => {
    return axiosClient.delete(`/admin/vouchers/${id}`);
  },

 // ==========================================
  // 2. QUẢN LÝ COMBO SALE (/api/v1/admin/combos)
  // ==========================================
  getAllCombos: () => {
    return axiosClient.get('/admin/combos');
  },

  createCombo: (comboData, imageFile = null) => {
    if (imageFile) {
      const formData = new FormData();
      formData.append('data', JSON.stringify(comboData));
      formData.append('image', imageFile);
      return axiosClient.post('/admin/combos', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }
    return axiosClient.post('/admin/combos', comboData);
  },

  updateCombo: (id, comboData, imageFile = null) => {
    if (imageFile) {
      const formData = new FormData();
      formData.append('data', JSON.stringify(comboData));
      formData.append('image', imageFile);
      return axiosClient.put(`/admin/combos/${id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }
    return axiosClient.put(`/admin/combos/${id}`, comboData);
  },

  toggleComboVoucher: (id) => {
    return axiosClient.patch(`/admin/combos/${id}/toggle-voucher`);
  },

  deleteCombo: (id) => {
    return axiosClient.delete(`/admin/combos/${id}`);
  },

  // Lấy danh sách sản phẩm để Admin chọn ghép vào Combo
  getProductsForCombo: () => axiosClient.get('/admin/products')
};

export const getAllVouchers = adminVoucherApi.getAllVouchers;
export const createVoucher = adminVoucherApi.createVoucher;
export const updateVoucher = adminVoucherApi.updateVoucher;
export const deleteVoucher = adminVoucherApi.deleteVoucher;

export default adminVoucherApi;
