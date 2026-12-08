import axiosClient from '../axiosClient';

export const adminDashboardApi = {
  getManagerSales: (startDate, endDate, signal) => axiosClient.get('/admin/dashboard/manager-sales', {
    params: { startDate, endDate }, signal,
  }),
  getManagerInvoice: (id, startDate, endDate, signal) => axiosClient.get(`/admin/dashboard/manager-sales/invoices/${id}`, {
    params: { startDate, endDate }, signal,
  }),

  // 1. Lấy dữ liệu tổng quan
  getSummary: (startDate, endDate) => {
    return axiosClient.get('/admin/dashboard/summary', {
      params: { startDate, endDate }
    });
  },

  // 2. Lấy danh sách hóa đơn đã thanh toán theo khoảng thời gian
  getInvoicesByDate: (startDate, endDate) => {
    return axiosClient.get('/admin/dashboard/invoices-by-date', {
      params: { startDate, endDate }
    });
  },

  // 3. Lấy chi tiết 1 hóa đơn (kèm món, topping & pha chế)
  getInvoiceDetail: (id, signal) => {
    return axiosClient.get(`/admin/dashboard/invoices/${id}`, { signal });
  },

  // 3.1 Sửa phương thức thanh toán và ghi chú hóa đơn, kèm lý do ghi Audit Log
  updateInvoice: (id, payload) => {
    return axiosClient.put(`/admin/dashboard/invoices/${id}`, payload);
  },

  // 3.2 Xóa hóa đơn (bắt buộc kèm lý do ghi Audit Log)
  deleteInvoice: (id, reasonOrPayload = '') => {
    const reason =
      typeof reasonOrPayload === 'string'
        ? reasonOrPayload
        : reasonOrPayload?.reason || reasonOrPayload?.auditNote || '';

    return axiosClient.delete(`/admin/dashboard/invoices/${id}`, {
      params: { reason },
      data: { reason }
    });
  },

  // 4. Lấy danh sách sản phẩm bán chạy
  getTopProducts: (startDate, endDate) => {
    return axiosClient.get('/admin/dashboard/top-products', {
      params: { startDate, endDate }
    });
  },

  // 5. Lấy dữ liệu biểu đồ doanh thu & đồ uống theo ngày
  getRevenueChart: (startDate, endDate) => {
    return axiosClient.get('/admin/dashboard/revenue-chart', {
      params: { startDate, endDate }
    });
  },

  // 6. Lấy danh sách topping bán chạy
  getTopToppings: (startDate, endDate) => {
    return axiosClient.get('/admin/dashboard/top-toppings', {
      params: { startDate, endDate }
    });
  },

  // 7. Lấy dữ liệu biểu đồ topping theo ngày
  getToppingChart: (startDate, endDate) => {
    return axiosClient.get('/admin/dashboard/topping-chart', {
      params: { startDate, endDate }
    });
  },

};
