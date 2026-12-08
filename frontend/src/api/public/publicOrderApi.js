// Facade: giữ nguyên import và tên hàm của các component hiện tại.
import dineInOrderApi from './dineInOrderApi';
import takeawayOrderApi from './takeawayOrderApi';
import publicPaymentApi from './publicPaymentApi';
import publicMenuApi from './publicMenuApi';
import publicVoucherApi from './publicVoucherApi';
import axiosClient from '../axiosClient';

export const publicOrderApi = {
  checkStoreAccess: (signal) => axiosClient.get('/public/orders/store-access', { signal }),
  ...dineInOrderApi,
  ...takeawayOrderApi,
  ...publicPaymentApi,
  ...publicMenuApi,
  ...publicVoucherApi,
};

export default publicOrderApi;
