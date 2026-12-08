import axiosClient from '../axiosClient';

export const publicMenuApi = {
  // 0A. Lấy danh sách Combo sale đang mở bán cho menu
  getActiveCombos: () =>
    axiosClient.get('/public/orders/combos'),

  // 0B. Lấy danh sách topping hợp lệ của 1 sản phẩm
  getAvailableToppingsByProduct: (productId) =>
    axiosClient.get(`/public/orders/products/${productId}/toppings`),
};

export default publicMenuApi;
