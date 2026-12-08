import axiosClient from '../axiosClient';
import publicPaymentApi from './publicPaymentApi';

export const publicBookingApi = {
  // Danh mục topping đang hiển thị và còn hàng cho đặt món trước.
  getAllToppings: () => {
    return axiosClient.get('/public/toppings');
  },
};

export const customerBookingApi = {
  // 1. Kiểm tra danh sách bàn khả dụng theo ngày giờ chọn (chặn 4h nếu bàn đang có khách & check trùng lịch)
  getAvailableTables: (bookingTime) => {
    return axiosClient.get('/customer/bookings/tables', {
      params: bookingTime ? { bookingTime } : {},
    });
  },

  // 2. Tạo đơn đặt bàn (kèm chọn món, size, topping, áp voucher)
  createBooking: (bookingData) => {
    return axiosClient.post('/customer/bookings', bookingData);
  },

  getMyBookings: (params, signal) => {
    return axiosClient.get('/customer/bookings/my-bookings', { params, signal });
  },

  getCheckedInTables: () => axiosClient.get('/customer/bookings/active-tables'),

  getUpcomingReminder: () => {
    return axiosClient.get('/customer/bookings/upcoming-reminder');
  },

  // 5. Xem chi tiết 1 đơn đặt bàn & hóa đơn
  getBookingDetail: (bookingId) => {
    return axiosClient.get(`/customer/bookings/${bookingId}`);
  },

  // 6. Khách hàng gửi yêu cầu cập nhật đặt bàn (đổi khu vực, bàn, giờ hẹn, món đặt trước)
  updateBooking: (bookingId, updateData) => {
    return axiosClient.put(`/customer/bookings/${bookingId}/update`, updateData);
  },

  // 7. Khách hàng gửi yêu cầu hủy đặt bàn (chờ duyệt)
  requestCancelBooking: (bookingId, cancelReason) => {
    return axiosClient.post(`/customer/bookings/${bookingId}/request-cancel`,
      typeof cancelReason === 'string' ? { cancelReason } : (cancelReason ?? null));
  },

  // 8. Khách hàng bấm Check-in nhận bàn
  checkInBooking: (bookingId) => {
    return axiosClient.post(`/customer/bookings/${bookingId}/check-in`);
  },

  // 9. Lấy danh sách Voucher khả dụng
  getMyVouchers: () => {
    return axiosClient.get('/customer/vouchers/my-vouchers');
  },
  // Thanh toán dùng chung; chỉ backend được xác nhận PAID.
  createPayPalQr: publicPaymentApi.createPayPalQr,
  cancelPayPalDraft: publicPaymentApi.cancelPayPalDraft,
  getOrderById: publicPaymentApi.getOrderById,
};
