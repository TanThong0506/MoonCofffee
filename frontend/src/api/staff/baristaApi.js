import axiosClient from '../axiosClient';
import {requireSource} from './staffActivityApi';
export const baristaApi = {
  // 1A. Lấy danh sách hàng đợi từng món & combo FIFO (GET)
  getPendingOrders: (baristaId) =>
    axiosClient.get('/staff/bartender/orders/pending', {
      params: { ...(baristaId ? { baristaId } : {}) },
    }),

  // 1B. Lấy danh sách hàng đợi gom theo từng Bill (GET)
  getPendingBills: (baristaId) =>
    axiosClient.get('/staff/bartender/bills/pending', {
      params: { ...(baristaId ? { baristaId } : {}) },
    }),

  // 2. Nhận làm món lẻ hoặc combo trong bill (PUT)
  startItem: (itemId, baristaId, source = null) =>
    axiosClient.put(`/staff/bartender/items/${itemId}/start`, null, {
      params: {
        ...(baristaId ? { baristaId } : {}),
        source: requireSource(source),
      },
    }),

  // 3. Nhận làm cả Bill (PUT)
  confirmOrder: (orderId, baristaId, source = null) =>
    axiosClient.put(`/staff/bartender/orders/${orderId}/confirm`, null, {
      params: {
        ...(baristaId ? { baristaId } : {}),
        source: requireSource(source),
      },
    }),

  // 4. Hoàn thành món lẻ hoặc cả combo trong bill (PUT)
  completeItem: (itemId, baristaId, source = null) =>
    axiosClient.put(`/staff/bartender/items/${itemId}/complete`, null, {
      params: {
        ...(baristaId ? { baristaId } : {}),
        source: requireSource(source),
      },
    }),

  // 4C. Đảo trạng thái hoàn thành từng món con trong Combo: Tích xong <-> Bỏ tích (PUT)
  toggleComboSubItem: (itemId, comboItemId, baristaId, source = null) =>
    axiosClient.put(
      `/staff/bartender/items/${itemId}/combo-items/${comboItemId}/toggle`,
      null,
      {
        params: {
          ...(baristaId ? { baristaId } : {}),
          source: requireSource(source),
        },
      }
    ),

  // 5. Hoàn thành cả Bill (PUT)
  completeOrder: (orderId, baristaId, source = null) =>
    axiosClient.put(`/staff/bartender/orders/${orderId}/complete`, null, {
      params: {
        ...(baristaId ? { baristaId } : {}),
        source: requireSource(source),
      },
    }),

  // 6. Hủy món / Combo kèm lý do (PUT)
  cancelItem: (itemId, baristaId, cancelReason, source = null) =>
    axiosClient.put(`/staff/bartender/items/${itemId}/cancel`, null, {
      params: {
        ...(baristaId ? { baristaId } : {}),
        cancelReason,
        source: requireSource(source),
      },
    }),

  // 7.1 Xem toàn bộ danh sách Món (không giá)
  getAllProducts: (baristaId) =>
    axiosClient.get('/staff/bartender/menu/products', {
      params: { ...(baristaId ? { baristaId } : {}) },
    }),

  // 7.2 Bật / Tắt hoạt động của 1 Món
  toggleProductAvailability: (productId, baristaId, isAvailable = null) =>
    axiosClient.put(`/staff/bartender/menu/products/${productId}/toggle`, null, {
      params: {
        ...(baristaId ? { baristaId } : {}),
        ...(typeof isAvailable === 'boolean' ? { isAvailable } : {}),
      },
    }),

  // 7.3 Xem toàn bộ danh sách Topping (không giá)
  getAllToppings: (baristaId) =>
    axiosClient.get('/staff/bartender/menu/toppings', {
      params: { ...(baristaId ? { baristaId } : {}) },
    }),

  // 7.4 Bật / Tắt hoạt động của 1 Topping
  toggleToppingAvailability: (toppingId, baristaId, isAvailable = null) =>
    axiosClient.put(`/staff/bartender/menu/toppings/${toppingId}/toggle`, null, {
      params: {
        ...(baristaId ? { baristaId } : {}),
        ...(typeof isAvailable === 'boolean' ? { isAvailable } : {}),
      },
    }),

  // 7.5 Xem toàn bộ danh sách Combo (kèm món thành phần, không giá)
  getAllCombos: (baristaId) =>
    axiosClient.get('/staff/bartender/menu/combos', {
      params: { ...(baristaId ? { baristaId } : {}) },
    }),

  // 7.6 Bật / Tắt hoạt động của 1 Combo
  toggleComboAvailability: (comboId, baristaId, isAvailable = null) =>
    axiosClient.put(`/staff/bartender/menu/combos/${comboId}/toggle`, null, {
      params: {
        ...(baristaId ? { baristaId } : {}),
        ...(typeof isAvailable === 'boolean' ? { isAvailable } : {}),
      },
    }),
};

