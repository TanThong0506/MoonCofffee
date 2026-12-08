import axiosClient from '../axiosClient';

const customerOrderApi = {
  getMyOrders: (params, signal) => {
    return axiosClient.get('/customer/orders', { params, signal });
  },

  // 2. Lấy chi tiết một hóa đơn cụ thể theo orderId
  getOrderDetailById: (orderId) => {
    const url = `/customer/orders/${orderId}`;
    return axiosClient.get(url);
  }
};

export default customerOrderApi;
